import Foundation
import SwiftUI
import AlarmKit
import AppIntents
import UserNotifications
import WidgetKit

struct TeamAlarmMeta: AlarmMetadata {
    var team: String
    var alarm: String
}

extension Notification.Name { static let openRing = Notification.Name("cc.openRing") }

/// Runs when you stop the system alarm: opens the app on that alarm's ringing screen.
struct OpenRingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Open alarm"
    static let openAppWhenRun = true
    @Parameter(title: "Alarm") var alarm: String
    @Parameter(title: "Team") var team: String
    init() {}
    init(alarm: String, team: String) { self.alarm = alarm; self.team = team }
    func perform() async throws -> some IntentResult {
        let a = alarm, t = team
        await MainActor.run { PendingRing.set(alarm: a, team: t, silent: true) }
        return .result()
    }
}

/// An alarm the app should open on (from AlarmKit, a notification or a push). Kept in defaults so a cold launch sees it.
enum PendingRing {
    @MainActor static func set(alarm: String, team: String, silent: Bool) {
        UserDefaults.standard.set(["alarm": alarm, "team": team, "silent": silent ? "1" : ""], forKey: "pendingRing")
        NotificationCenter.default.post(name: .openRing, object: nil)
    }
    static func take() -> (alarm: String, team: String, silent: Bool)? {
        guard let d = UserDefaults.standard.dictionary(forKey: "pendingRing") as? [String: String],
              let a = d["alarm"], let t = d["team"] else { return nil }
        UserDefaults.standard.removeObject(forKey: "pendingRing")
        return (a, t, d["silent"] == "1")
    }
}

struct Occurrence: Hashable {
    let team: String, teamName: String, alarm: String, title: String, sound: String, fire: Date
}

/// Puts the next 7 days of "rings for me" alarms on the phone: AlarmKit where allowed
/// (rings through silent mode like a real alarm), otherwise time-sensitive notifications.
@MainActor
enum AlarmScheduler {
    private static var lastSig = ""

    /// Upcoming occurrences of one team's alarms that ring for this person.
    static func occurrences(_ st: TeamState, myIDs: [String], now: Date = .now, days: Int = 7) -> [Occurrence] {
        var out: [Occurrence] = []
        for a in st.alarms where a.rings && !myIDs.allSatisfy({ a.muted.contains($0) }) {
            var cal = Calendar(identifier: .gregorian)
            cal.timeZone = TimeZone(identifier: a.tz) ?? .current
            let start = cal.startOfDay(for: now)
            for i in 0...days {
                guard let day = cal.date(byAdding: .day, value: i, to: start) else { continue }
                let key = T.ymd(day, cal), dow = cal.component(.weekday, from: day) - 1
                guard !a.paused.contains(key), a.dates.contains(key) || a.days.contains(dow),
                      let fire = cal.date(bySettingHour: a.hour, minute: a.minute, second: 0, of: day), fire > now else { continue }
                out.append(Occurrence(team: st.team.id, teamName: st.team.name, alarm: a.id, title: a.title, sound: a.sound, fire: fire))
            }
        }
        return out.sorted { $0.fire < $1.fire }
    }

    static func requestPermissions() async {
        _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])
        if AlarmManager.shared.authorizationState == .notDetermined { _ = try? await AlarmManager.shared.requestAuthorization() }
    }

    /// Replace what's on the phone with `occ`. Does nothing if nothing changed since the last call.
    static func apply(_ occ: [Occurrence]) async {
        let alarmKit = AlarmManager.shared.authorizationState == .authorized
        let sig = "\(alarmKit)|" + occ.map { "\($0.alarm)\($0.fire.timeIntervalSince1970)\($0.title)\($0.sound)" }.joined(separator: ",")
        guard sig != lastSig else { return }
        lastSig = sig
        writeWidget(occ.first)

        // custom sounds have to be on disk before the system can play them
        for ref in Set(occ.map { "\($0.sound)|\($0.team)" }) {
            let p = ref.split(separator: "|").map(String.init)
            _ = await Sounds.file(p[0], team: p[1])
        }

        let center = UNUserNotificationCenter.current()
        let pending = await center.pendingNotificationRequests().map(\.identifier).filter { $0.hasPrefix("cc-") }
        center.removePendingNotificationRequests(withIdentifiers: pending)
        for a in (try? AlarmManager.shared.alarms) ?? [] { try? AlarmManager.shared.cancel(id: a.id) }

        for o in occ.prefix(60) {   // ponytail: 60 keeps under the 64 pending-notification cap; a week rarely needs more
            if alarmKit {
                let alert = AlarmPresentation.Alert(title: LocalizedStringResource(stringLiteral: o.title))
                let attrs = AlarmAttributes(presentation: AlarmPresentation(alert: alert),
                                            metadata: TeamAlarmMeta(team: o.team, alarm: o.alarm), tintColor: Theme.lime)
                do {
                    _ = try await AlarmManager.shared.schedule(id: UUID(), configuration: .alarm(
                        schedule: .fixed(o.fire), attributes: attrs, stopIntent: OpenRingIntent(alarm: o.alarm, team: o.team),
                        sound: .named(Sounds.fileName(o.sound))))
                    continue
                } catch {}   // fall through to a notification
            }
            let c = UNMutableNotificationContent()
            c.title = o.title
            c.body = "\(o.teamName). Slide to stop so your team sees you’re up."
            c.sound = UNNotificationSound(named: UNNotificationSoundName(Sounds.fileName(o.sound)))
            c.interruptionLevel = .timeSensitive
            c.userInfo = ["alarm": o.alarm, "team": o.team]
            let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: o.fire)
            try? await center.add(UNNotificationRequest(identifier: "cc-\(o.alarm)-\(Int(o.fire.timeIntervalSince1970))", content: c,
                                                        trigger: UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)))
        }
    }

    static func clearAll() async {
        lastSig = ""
        UNUserNotificationCenter.current().removeAllPendingNotificationRequests()
        for a in (try? AlarmManager.shared.alarms) ?? [] { try? AlarmManager.shared.cancel(id: a.id) }
        writeWidget(nil)
    }

    private static func writeWidget(_ o: Occurrence?) {
        let d = SharedStore.defaults
        d.set(o?.title, forKey: "nextTitle")
        d.set(o?.teamName, forKey: "nextTeam")
        d.set(o?.fire.timeIntervalSince1970, forKey: "nextFire")
        WidgetCenter.shared.reloadAllTimelines()
    }
}
