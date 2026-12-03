import SwiftUI
import UIKit

struct RingInfo {
    var active = false
    var start: Date?
    var wakes: [Wake] = []
    var people: [Member] = []
    var upN = 0
    var iAmUp = false
}

enum MainTab: Hashable { case home, schedule, settings, add }
enum SheetRoute: Identifiable, Hashable {
    case join(String), create
    var id: String { switch self { case .join(let c): "join\(c)"; case .create: "create" } }
}
/// quick: the one-page edit sheet (existing alarms); otherwise the 3-step editor.
struct EditorRoute: Identifiable { let id = UUID(); let alarm: Alarm?; let date: String?; var quick = false }
struct UndoItem: Identifiable { let id = UUID(); let message: String; let run: () async -> Void; let undo: () -> Void }

/// App state, ported from web/app.js: identity, teams, the current team's state, rings.
@MainActor @Observable
final class Store {
    static let shared = Store()
    private let d = UserDefaults.standard

    var registered: Bool { didSet { d.set(registered, forKey: "registered") } }
    var first: String { didSet { d.set(first, forKey: "first") } }
    var last: String { didSet { d.set(last, forKey: "last") } }
    var teamID: String? { didSet { d.set(teamID, forKey: "team") } }

    var teams: [TeamSummary] = []
    var st: TeamState?
    var loaded = false
    var offset: TimeInterval = 0
    var tab: MainTab = .home
    var homePage: String?

    var ringing: String?            // alarm id on the ringing screen
    var ringSilent = false          // opened from a stopped system alarm: don't ring again
    var editor: EditorRoute?
    var sheet: SheetRoute?
    var showCode = false
    var pendingJoin: String?
    var toast: String?
    var undo: UndoItem?

    @ObservationIgnored private var dismissed = Set<String>()
    @ObservationIgnored private var hidden: (id: String, teams: [TeamSummary])?
    @ObservationIgnored private var otherOcc: [String: [Occurrence]] = [:]
    @ObservationIgnored private var otherAt = Date.distantPast
    @ObservationIgnored private var stateSeq = 0
    @ObservationIgnored private var toastTask: Task<Void, Never>?
    @ObservationIgnored private var undoTask: Task<Void, Never>?
    @ObservationIgnored var pushToken: String? { didSet { sendPushToken() } }

    init() {
        registered = d.bool(forKey: "registered")
        first = d.string(forKey: "first") ?? ""
        last = d.string(forKey: "last") ?? ""
        teamID = d.string(forKey: "team")
    }

    // MARK: people + rings

    func now() -> Date { Date().addingTimeInterval(offset) }
    var team: TeamSummary? { teams.first { $0.id == teamID } }
    var members: [Member] { st?.members ?? [] }
    var me: Member? { members.first { $0.ids.contains(Identity.device) } }
    var myKey: String? { me?.id }
    var role: String { st?.me.role ?? me?.role ?? team?.role ?? "member" }
    var canEdit: Bool { role == "owner" || role == "editor" }
    var myDeviceIds: [String] { me?.ids ?? [Identity.device] }
    func isMe(_ m: Member) -> Bool { m.ids.contains(Identity.device) }
    func mutedPerson(_ a: Alarm, _ m: Member) -> Bool { !m.ids.isEmpty && m.ids.allSatisfy { a.muted.contains($0) } }
    func ringsForMe(_ a: Alarm) -> Bool { a.rings && !myDeviceIds.allSatisfy { a.muted.contains($0) } }
    func alarm(_ id: String?) -> Alarm? { st?.alarms.first { $0.id == id } }

    /// Is this alarm ringing right now, since when, and who's up (web ringInfo).
    func ringInfo(_ a: Alarm) -> RingInfo {
        guard a.rings else { return RingInfo() }
        let t = now(), occ = T.date(a.last), rAt = T.date(a.ring?.at)
        let start = [occ, rAt].compactMap { $0 }.max()
        let cur = rAt != nil && rAt! >= (occ ?? .distantPast).addingTimeInterval(-90)
        let wakes = cur ? a.ring!.wakes : []
        let ended = cur && a.ring?.ended != nil
        let active = start != nil && t.timeIntervalSince(start!) < 30 * 60 && !ended
        let people = members.filter { !mutedPerson(a, $0) }
        let up = Set(wakes.map(\.id))
        return RingInfo(active: active, start: start, wakes: wakes, people: people,
                        upN: people.filter { up.contains($0.id) }.count, iAmUp: myKey.map(up.contains) ?? false)
    }

    /// Alarms home shows: will ring or show, soonest first; a ringing one first.
    var homeAlarms: [Alarm] {
        (st?.alarms ?? []).filter { $0.next != nil || ringInfo($0).active }
            .sorted { key($0) < key($1) }
    }
    private func key(_ a: Alarm) -> Double { ringInfo(a).active ? 0 : T.date(a.next)?.timeIntervalSince1970 ?? .infinity }

    // MARK: loading

    func loadTeams() async throws {
        var t = try await API.rpc("cc_my_teams", as: [TeamSummary].self)
        if let h = hidden { t.removeAll { $0.id == h.id } }
        teams = t
        if !teams.contains(where: { $0.id == teamID }) { teamID = teams.first?.id }
    }

    func loadState() async {
        guard let id = teamID else { st = nil; return }
        stateSeq += 1
        let seq = stateSeq
        do {
            let s = try await API.rpc("cc_team_state", ["p_team": id], as: TeamState.self)
            guard seq == stateSeq, id == teamID else { return }   // a newer request or a team switch won
            st = s
            if let n = T.date(s.now) { offset = n.timeIntervalSinceNow }
            await reschedule()
        } catch {
            if error.localizedDescription.contains("not on this team") { st = nil; try? await loadTeams(); await loadState() }
        }
    }

    /// First load and every foreground.
    func boot() async {
        guard registered else { loaded = true; return }
        do { try await loadTeams() } catch { show("Can’t reach the server") }
        await loadState()
        loaded = true
        sendPushToken()
        if let c = pendingJoin { pendingJoin = nil; sheetJoin(c) }
        takePendingRing()
    }

    /// Every 2 s while the app is open.
    func poll(tick: Int) async {
        guard registered else { return }
        if tick % 10 == 0 { try? await loadTeams() }
        await loadState()
        checkRinging()
    }

    // MARK: phone alarms

    func reschedule() async {
        guard let st else { return }
        var occ = AlarmScheduler.occurrences(st, myIDs: myDeviceIds)
        // other teams: refresh their alarms once a minute
        if Date().timeIntervalSince(otherAt) > 60 {
            otherAt = Date()
            var next: [String: [Occurrence]] = [:]
            for t in teams where t.id != st.team.id {
                if let s = try? await API.rpc("cc_team_state", ["p_team": t.id], as: TeamState.self) {
                    let mine = s.members?.first { $0.ids.contains(Identity.device) }?.ids ?? [Identity.device]
                    next[t.id] = AlarmScheduler.occurrences(s, myIDs: mine)
                }
            }
            otherOcc = next
        }
        occ += otherOcc.filter { k, _ in k != st.team.id && teams.contains { $0.id == k } }.values.flatMap { $0 }
        await AlarmScheduler.apply(occ.sorted { $0.fire < $1.fire })
    }

    // MARK: ringing

    func checkRinging() {
        guard ringing == nil, editor == nil, let st else { return }
        for a in st.alarms {
            let ri = ringInfo(a)
            if ri.active, ringsForMe(a), !ri.iAmUp, !dismissed.contains(ringKey(a, ri)) { openRing(a.id); return }
        }
    }
    func ringKey(_ a: Alarm, _ ri: RingInfo) -> String { "\(a.id)@\(ri.start?.timeIntervalSince1970 ?? 0)" }
    func openRing(_ id: String, silent: Bool = false) {
        guard ringing == nil else { return }
        editor = nil; sheet = nil
        ringSilent = silent
        ringing = id
    }
    func closeRing() {
        if let a = alarm(ringing) { dismissed.insert(ringKey(a, ringInfo(a))) }
        SoundPlayer.shared.stop()
        withAnimation(Theme.spring) { ringing = nil; tab = .home }
        Task { await loadState() }
    }

    /// From AlarmKit, a notification or a push: switch to that team, then open its ringing screen.
    func takePendingRing() {
        guard registered, let p = PendingRing.take() else { return }
        Task {
            if p.team != teamID, teams.contains(where: { $0.id == p.team }) { teamID = p.team; st = nil }
            await loadState()
            if alarm(p.alarm) != nil { openRing(p.alarm, silent: p.silent) }
        }
    }

    func imUp() async throws {
        guard let id = ringing, let team = teamID else { return }
        let r = try await API.rpc("cc_im_up", ["p_team": team, "p_alarm": id], as: ImUp.self)
        // count yourself right away, even if the next refresh fails
        if let i = st?.alarms.firstIndex(where: { $0.id == id }), let k = myKey, var s = st {
            let start = ringInfo(s.alarms[i]).start ?? now()
            if s.alarms[i].ring?.id != r.ring { s.alarms[i].ring = Ring(id: r.ring, at: ISO8601DateFormatter().string(from: start), ended: nil, wakes: []) }
            if !(s.alarms[i].ring?.wakes.contains { $0.id == k } ?? true) {
                s.alarms[i].ring?.wakes.append(Wake(id: k, at: ISO8601DateFormatter().string(from: now())))
            }
            st = s
        }
        await loadState()
    }

    func ringNow(_ a: Alarm) async {
        guard let team = teamID else { return }
        do {
            _ = try await API.call("cc_ring_now", ["p_team": team, "p_alarm": a.id])
            API.push(team: team, alarm: a.id, kind: "ring")
            show("Ringing the team")
            await loadState(); checkRinging()
        } catch { show(error.localizedDescription == "already ringing" ? "Already ringing" : error.localizedDescription) }
    }

    func endRing(_ a: Alarm) async {
        guard let team = teamID else { return }
        do { _ = try await API.call("cc_end_ring", ["p_team": team, "p_alarm": a.id]); show("Alarm ended"); await loadState() }
        catch { show(error.localizedDescription) }
    }

    // MARK: account + teams

    func register(first f: String, last l: String) async throws {
        _ = try await API.call("cc_register", ["p_first": f, "p_last": l])
        first = f; last = l
        if !registered {
            registered = true
            try? await loadTeams()
            await loadState()
            loaded = true
            Task { await requestPermissions() }
            if let c = pendingJoin { pendingJoin = nil; sheetJoin(c) }
        } else { await loadState() }
    }

    func requestPermissions() async {
        await AlarmScheduler.requestPermissions()
        UIApplication.shared.registerForRemoteNotifications()
        await reschedule()
    }

    private func sendPushToken() {
        guard registered, let t = pushToken else { return }
        Task { _ = try? await API.call("cc_set_push_token", ["p_token": t]) }
    }

    func createTeam(name: String, logo: String?) async throws {
        struct R: Decodable { let id: String; let code: String }
        let t = try await API.rpc("cc_create_team", ["p_name": name], as: R.self)
        teamID = t.id
        if let logo { do { _ = try await API.call("cc_set_logo", ["p_team": t.id, "p_logo": logo]) } catch { show("Logo didn’t upload. Add it in Settings.") } }
        try? await loadTeams()
        await loadState()
        tab = .home
        showCode = true
    }

    func join(code: String) async throws {
        struct R: Decodable { let id: String }
        let t = try await API.rpc("cc_join_team", ["p_code": code], as: R.self)
        teamID = t.id
        st = nil
        try? await loadTeams()
        await loadState()
        tab = .home
        sheet = nil
        Haptic.success()
    }

    func sheetJoin(_ code: String) { sheet = .join(code) }

    func switchTeam(_ id: String) {
        guard id != teamID else { return }
        teamID = id; st = nil; homePage = nil
        Task { await loadState() }
    }

    /// clique://join?code=ABC123 or https://clique-clock.vercel.app/?join=ABC123
    func handle(url: URL) {
        let q = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        let raw = q.first { $0.name == "code" || $0.name == "join" }?.value ?? ""
        let code = raw.uppercased().filter { $0.isLetter || $0.isNumber }
        guard code.count == 6 else { return }
        if registered && loaded { sheetJoin(code) } else { pendingJoin = code }
    }

    func inviteURL(_ t: TeamSummary) -> URL { URL(string: Config.inviteBase + t.code)! }
    func inviteText(_ t: TeamSummary) -> String { "Join \(t.name) on Clique. Tap the link, or enter code \(t.code)." }

    // Leaving and deleting wait 5 s behind an Undo toast. The team hides right away.
    func leaveOrDelete(_ t: TeamSummary, delete: Bool) {
        hidden = (t.id, teams)
        withAnimation(Theme.spring) {
            teams.removeAll { $0.id == t.id }
            teamID = teams.first?.id; st = nil; tab = .home
        }
        Task { await loadState() }
        showUndo(UndoItem(message: delete ? "Deleted \(t.name)" : "Left \(t.name)", run: { [weak self] in
            do { _ = try await API.call(delete ? "cc_delete_team" : "cc_leave_team", ["p_team": t.id]) } catch { self?.show(error.localizedDescription) }
            self?.hidden = nil
            try? await self?.loadTeams()
            await self?.loadState()
        }, undo: { [weak self] in
            guard let self, let h = self.hidden else { return }
            self.hidden = nil
            withAnimation(Theme.spring) { self.teams = h.teams; self.teamID = h.id }
            Task { await self.loadState() }
        }))
    }

    func signOut() async {
        undoTask?.cancel(); undo = nil
        await AlarmScheduler.clearAll()
        Identity.reset()
        withAnimation(Theme.spring) {
            registered = false; first = ""; last = ""; teamID = nil; teams = []; st = nil; tab = .home; homePage = nil
        }
    }

    // MARK: alarms

    func saveAlarm(id: String?, title: String, hour: Int, minute: Int, days: [Int], dates: [String], location: String,
                   rings: Bool, ringFor: [String]?, sound: String) async throws {
        guard let team = teamID else { return }
        // every field is sent: null means "keep the current value" on the server.
        // ringFor = person keys it rings for (migration 10); a Reminder sends nil so the people choice is kept.
        let saved = try await API.rpc("cc_save_alarm", [
            "p_team": team, "p_alarm": id, "p_title": title, "p_hour": hour, "p_minute": minute, "p_days": days, "p_dates": dates,
            "p_location": location, "p_rings": rings, "p_ring_me": nil, "p_sound": sound, "p_tz": TimeZone.current.identifier,
            "p_ring_for": rings ? ringFor : nil,
        ], as: String.self)
        API.push(team: team, alarm: saved, kind: "alarm")
        await loadState()
    }

    func deleteAlarm(_ a: Alarm) async {
        guard let team = teamID else { return }
        do { _ = try await API.call("cc_delete_alarm", ["p_team": team, "p_alarm": a.id]); show("Alarm deleted"); await loadState() }
        catch { show(error.localizedDescription) }
    }

    func pause(_ a: Alarm, day: String, _ paused: Bool) async throws {
        guard let team = teamID else { return }
        _ = try await API.call("cc_pause_alarm", ["p_team": team, "p_alarm": a.id, "p_day": day, "p_paused": paused])
    }

    // MARK: toasts

    func show(_ msg: String) {
        withAnimation(Theme.spring) { toast = msg }
        toastTask?.cancel()
        toastTask = Task { try? await Task.sleep(for: .seconds(min(4, max(2, Double(msg.count) * 0.04)))); if !Task.isCancelled { withAnimation(Theme.spring) { toast = nil } } }
    }

    func showUndo(_ u: UndoItem) {
        if let old = undo { undoTask?.cancel(); Task { await old.run() } }
        withAnimation(Theme.spring) { undo = u }
        undoTask = Task {
            try? await Task.sleep(for: .seconds(5))
            guard !Task.isCancelled else { return }
            withAnimation(Theme.spring) { undo = nil }
            await u.run()
        }
    }

    func doUndo() {
        undoTask?.cancel()
        Haptic.tap()
        let u = undo
        withAnimation(Theme.spring) { undo = nil }
        u?.undo()
    }
}
