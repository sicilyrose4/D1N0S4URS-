import SwiftUI

/// Schedule tab (web schedule.js): Week / Month calendar with dots, agenda below, day sheet.
struct ScheduleView: View {
    @Environment(Store.self) private var store
    @Environment(\.accessibilityReduceMotion) private var rm
    @State private var month = false
    @State private var sel = T.ymd(.now)
    @State private var anchor = T.ymd(.now)   // a day inside the shown week or month
    @State private var dir: Edge = .trailing
    @State private var day: DayRoute?

    struct DayRoute: Identifiable { let id: String }

    private var today: String { T.ymd(store.now()) }
    private var alarms: [Alarm] { store.st?.alarms ?? [] }
    private func onDay(_ s: String) -> [Alarm] { alarms.filter { T.occursOn($0, s) || T.isPaused($0, s) && occursIgnoringPause($0, s) }.sorted { $0.hour * 60 + $0.minute < $1.hour * 60 + $1.minute } }
    private func occursIgnoringPause(_ a: Alarm, _ s: String) -> Bool { a.dates.contains(s) || a.days.contains(T.weekday(s)) }
    private func monday(_ s: String) -> String { T.addDays(s, -((T.weekday(s) + 6) % 7)) }
    private func first(_ s: String) -> String { String(s.prefix(8)) + "01" }

    private var days: [String] {
        if !month { let m = monday(anchor); return (0..<7).map { T.addDays(m, $0) } }
        let f = first(anchor), cal = Calendar.current
        let lastDay = T.ymd(cal.date(byAdding: DateComponents(month: 1, day: -1), to: T.parseYmd(f))!)
        let end = T.addDays(lastDay, 6 - (T.weekday(lastDay) + 6) % 7)
        var out: [String] = [], s = monday(f)
        while s <= end { out.append(s); s = T.addDays(s, 1) }
        return out
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text("Schedule").font(Theme.display(34))
                Spacer()
                Picker("Calendar view", selection: $month.animation(Theme.spring)) {
                    Text("Week").tag(false); Text("Month").tag(true)
                }
                .pickerStyle(.segmented).frame(width: 150)
            }
            .padding(.horizontal, 20).padding(.top, 14)
            calendar.padding(.horizontal, 16).padding(.top, 12)
            agenda
        }
        .teamBar()
        .background(BG())
        .sheet(item: $day) { d in DaySheet(day: d.id, onDay: onDay(d.id)) { a in openEditor(a, d.id) }.environment(store) }
    }

    // MARK: calendar

    private var calendar: some View {
        let ds = days, a = T.parseYmd(ds[0]), b = T.parseYmd(ds[min(6, ds.count - 1)]), cal = Calendar.current
        let am = cal.component(.month, from: a), bm = cal.component(.month, from: b)
        let label = month ? "\(T.MONTHS[cal.component(.month, from: T.parseYmd(anchor)) - 1]) \(cal.component(.year, from: T.parseYmd(anchor)))"
            : am == bm ? "\(T.MONTHS[am - 1]) \(cal.component(.year, from: a))" : "\(T.MONS[am - 1]) to \(T.MONS[bm - 1]) \(cal.component(.year, from: b))"
        return VStack(spacing: 8) {
            HStack(spacing: 6) {
                Text(label).font(Theme.display(20)).contentTransition(.numericText())
                Spacer()
                if !ds.contains(today) {
                    Button("Today") { withAnimation(Theme.spring) { sel = today; anchor = today } }
                        .font(.subheadline.weight(.bold)).foregroundStyle(Theme.lime).padding(.horizontal, 12).frame(height: 32)
                        .glassEffect(.regular.interactive(), in: .capsule)
                }
                Button { shift(-1) } label: { Image(systemName: "chevron.left").frame(width: 36, height: 36) }
                    .accessibilityLabel("Previous \(month ? "month" : "week")")
                Button { shift(1) } label: { Image(systemName: "chevron.right").frame(width: 36, height: 36) }
                    .accessibilityLabel("Next \(month ? "month" : "week")")
            }
            .font(.body.weight(.semibold)).foregroundStyle(.white)
            HStack(spacing: 0) { ForEach(Array("MTWTFSS").indices, id: \.self) { i in Text(String(Array("MTWTFSS")[i])).font(.caption.weight(.bold)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity) } }
                .accessibilityHidden(true)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 0), count: 7), spacing: 4) {
                ForEach(ds, id: \.self) { s in cell(s) }
            }
            .id(anchor + (month ? "m" : "w"))
            .transition(rm ? .opacity : .push(from: dir))
        }
        .padding(12)
        .glassEffect(.regular, in: .rect(cornerRadius: 24))
        .gesture(DragGesture(minimumDistance: 30).onEnded { v in
            if abs(v.translation.width) > 50 && abs(v.translation.width) > abs(v.translation.height) * 1.5 { shift(v.translation.width < 0 ? 1 : -1) }
        })
    }

    private func cell(_ s: String) -> some View {
        let n = onDay(s).count, isToday = s == today, isSel = s == sel, past = s < today
        let out = month && s.prefix(7) != anchor.prefix(7)
        let d = Calendar.current.component(.day, from: T.parseYmd(s))
        return Button { pick(s) } label: {
            VStack(spacing: 4) {
                Text("\(d)").font(.system(size: 16, weight: isToday || isSel ? .heavy : .semibold, design: .rounded))
                    .foregroundStyle(isSel ? Theme.limeInk : isToday ? Theme.lime : .white)
                Circle().fill(n > 0 ? (isSel ? Theme.limeInk : Theme.lime) : .clear).frame(width: 5, height: 5)
            }
            .frame(maxWidth: .infinity).frame(height: month ? 44 : 52)
            .background(isSel ? Theme.lime : .clear, in: .rect(cornerRadius: 14))
            .opacity(out ? 0.3 : past && !isSel ? 0.45 : 1)
            .contentShape(.rect)
        }
        .buttonStyle(.press)
        .accessibilityLabel("\(T.longDay(s))\(isToday ? ", today" : ""), \(n == 0 ? "no alarms" : "\(n) alarm\(n == 1 ? "" : "s")")")
    }

    private func shift(_ n: Int) {
        dir = n > 0 ? .trailing : .leading
        Haptic.tap()
        withAnimation(Theme.spring) {
            if month { anchor = T.ymd(Calendar.current.date(byAdding: .month, value: n, to: T.parseYmd(first(anchor)))!) }
            else { anchor = T.addDays(anchor, 7 * n) }
        }
    }

    private func pick(_ s: String) {
        Haptic.tap()
        withAnimation(Theme.spring) { sel = s }
        day = DayRoute(id: s)
    }

    private func openEditor(_ a: Alarm?, _ date: String) {
        day = nil
        // existing alarm: the quick edit sheet; "Add": the 3-step editor
        Task { try? await Task.sleep(for: .milliseconds(350)); store.editor = EditorRoute(alarm: a, date: date, quick: a != nil) }
    }

    // MARK: agenda (14 days from the selected day)

    private var agenda: some View {
        ScrollView {
            LazyVStack(spacing: 10) {
                if alarms.isEmpty {
                    if store.canEdit {
                        Button { store.editor = EditorRoute(alarm: nil, date: today) } label: { Label("Add your first alarm", systemImage: "plus") }
                            .buttonStyle(.lime).padding(.top, 20)
                    } else {
                        Text("No alarms yet. When your team sets one, it shows up here.").font(.subheadline).foregroundStyle(Theme.sub).padding(.top, 30)
                    }
                } else {
                    let groups = (0..<14).map { T.addDays(sel, $0) }.map { ($0, onDay($0)) }.filter { !$0.1.isEmpty }
                    if groups.isEmpty { Text("Nothing in the two weeks from \(T.dayName(sel)).").font(.subheadline).foregroundStyle(Theme.sub).padding(.top, 30) }
                    ForEach(groups, id: \.0) { s, list in group(s, list) }
                }
            }
            .padding(.horizontal, 20).padding(.vertical, 14)
        }
        .scrollIndicators(.hidden)
    }

    private func group(_ s: String, _ list: [Alarm]) -> some View {
        Button { pick(s) } label: {
            HStack(alignment: .top, spacing: 14) {
                VStack(spacing: 0) {
                    Text("\(Calendar.current.component(.day, from: T.parseYmd(s)))").font(Theme.display(24))
                    Text(s == today ? "TODAY" : T.DAYS[T.weekday(s)].uppercased()).font(Theme.kicker).foregroundStyle(s == today ? Theme.lime : Theme.sub)
                }
                .frame(width: 48)
                VStack(spacing: 10) {
                    ForEach(list) { a in
                        let paused = T.isPaused(a, s)
                        HStack(spacing: 10) {
                            // time sits under the title so the title keeps its room next to the tag and the pencil
                            VStack(alignment: .leading, spacing: 2) {
                                Text(a.title).font(.body.weight(.semibold)).lineLimit(1)
                                Text(T.time(a.hour, a.minute) + (a.location.isEmpty ? "" : " · \(a.location)"))
                                    .font(.subheadline.monospacedDigit()).foregroundStyle(Theme.sub).lineLimit(1)
                            }
                            .layoutPriority(1)
                            Spacer(minLength: 4)
                            AlarmTag(rings: a.rings, paused: paused).fixedSize()
                            if store.canEdit && s >= today {
                                Button { Haptic.tap(); store.editor = EditorRoute(alarm: a, date: s, quick: true) } label: {
                                    Image(systemName: "pencil").font(.footnote.weight(.bold)).foregroundStyle(Theme.sub)
                                        .frame(width: 32, height: 32).background(Theme.surface2, in: .circle)
                                }
                                .buttonStyle(.press).accessibilityLabel("Edit \(a.title)")
                            }
                        }
                        .opacity(paused ? 0.45 : a.rings ? 1 : 0.75)
                    }
                }
            }
            .foregroundStyle(.white)
            .padding(14).frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.surface, in: .rect(cornerRadius: 20))
            .opacity(s < today ? 0.5 : 1)
        }
        .buttonStyle(.press)
    }
}

/// One day: tap to edit, hold for Edit / Pause this day / Delete. Past days show who got up.
struct DaySheet: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let day: String
    let onDay: [Alarm]
    let edit: (Alarm?) -> Void
    @State private var history: [HistoryRing]?
    @State private var histError = false
    @State private var openWho = Set<String>()
    @State private var deleting: Alarm?

    private var today: String { T.ymd(store.now()) }

    var body: some View {
        let past = day < today, ed = store.canEdit && !past
        let kick = past ? "Past" : day == today ? "Today" : day == T.addDays(today, 1) ? "Tomorrow" : T.LONGDAYS[T.weekday(day)]
        ScrollView {
          VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: 4) {
                Text(kick.uppercased()).font(Theme.kicker).tracking(1).foregroundStyle(day == today ? Theme.lime : Theme.sub)
                Text(T.dayName(day)).font(Theme.display(28))
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 24).padding(.top, 28).padding(.bottom, 20)
            // header: the web day card gradient (lime glow top left) with grain
            .background(LinearGradient(stops: [.init(color: Theme.lime.opacity(0.2), location: 0), .init(color: Theme.lime.opacity(0.04), location: 0.38),
                                               .init(color: .clear, location: 0.7)], startPoint: .topLeading, endPoint: .bottomTrailing).noisy())
            VStack(alignment: .leading, spacing: 12) {
                if onDay.isEmpty { Text(past ? "No alarms this day." : "Nothing set for this day.").foregroundStyle(Theme.sub) }
                ForEach(onDay) { a in
                    if ed {
                        Button { edit(a) } label: { card(a) }
                            .buttonStyle(.press)
                            .contextMenu {
                                Button { edit(a) } label: { Label("Edit", systemImage: "pencil") }
                                Button { pause(a) } label: {
                                    T.isPaused(a, day) ? Label("Resume this day", systemImage: "play") : Label("Pause this day", systemImage: "pause")
                                }
                                Button(role: .destructive) { deleting = a } label: { Label("Delete", systemImage: "trash") }
                            }
                    } else {
                        VStack(alignment: .leading, spacing: 8) {
                            card(a)
                            if past && a.rings && !T.isPaused(a, day) { who(a) }
                        }
                    }
                }
                if ed && !onDay.isEmpty { Text("Tap to edit. Hold for more.").font(.footnote).foregroundStyle(Theme.muted) }
                if ed {
                    Button { edit(nil) } label: {
                        Label("Add an alarm", systemImage: "plus").font(.body.weight(.semibold)).foregroundStyle(Theme.lime)
                            .frame(maxWidth: .infinity).frame(height: 52)
                            .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Theme.lime.opacity(0.35), style: StrokeStyle(lineWidth: 1.5, dash: [5, 4])))
                    }
                    .buttonStyle(.press)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 24).padding(.bottom, 24)
          }
        }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
        .task { if day < today && onDay.contains(where: \.rings) { await loadHistory() } }
        .confirmationDialog("Delete “\(deleting?.title ?? "")”?", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } }), titleVisibility: .visible) {
            Button("Delete alarm", role: .destructive) {
                if let a = deleting { Task { await store.deleteAlarm(a); dismiss() } }
            }
        } message: {
            let a = deleting
            Text((a?.days.isEmpty == false || (a?.dates.count ?? 0) > 1)
                 ? "It's removed from every day, for everyone on the team. To skip just this day, pause it instead."
                 : "It's removed for everyone on the team.")
        }
    }

    private func card(_ a: Alarm) -> some View {
        let paused = T.isPaused(a, day)
        return VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(T.time(a.hour, a.minute)).font(Theme.display(24)); Spacer(); AlarmTag(rings: a.rings, paused: paused)
                if store.canEdit && day >= today {
                    Image(systemName: "pencil").font(.footnote.weight(.bold)).foregroundStyle(Theme.sub)
                        .frame(width: 32, height: 32).background(Theme.surface2, in: .circle).accessibilityHidden(true)
                }
            }
            Text(a.title).font(.body.weight(.semibold))
            if !a.location.isEmpty { Label(a.location, systemImage: "mappin").font(.footnote).foregroundStyle(Theme.sub) }
        }
        .foregroundStyle(.white)
        .padding(16).frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.surface, in: .rect(cornerRadius: 18))
        .opacity(paused ? 0.5 : 1)
    }

    @ViewBuilder private func who(_ a: Alarm) -> some View {
        if histError { Text("Couldn't load who got up.").font(.footnote).foregroundStyle(Theme.sub) }
        else if let h = history {
            if let r = h.first(where: { $0.alarm_id == a.id }) {
                let wakes = r.wakes.sorted { (T.date($0.at) ?? .now) < (T.date($1.at) ?? .now) }
                let up = Set(wakes.map(\.id)), asleep = store.members.filter { !up.contains($0.id) }
                let isOpen = openWho.contains(a.id)
                Button { withAnimation(Theme.spring) { if isOpen { openWho.remove(a.id) } else { openWho.insert(a.id) } } } label: {
                    HStack(spacing: 6) { Text("\(wakes.count) of \(wakes.count + asleep.count) up"); Image(systemName: "chevron.down").rotationEffect(.degrees(isOpen ? 180 : 0)) }
                        .font(.subheadline.weight(.semibold)).foregroundStyle(Theme.sub)
                }
                if isOpen {
                    ForEach(Array(wakes.enumerated()), id: \.offset) { i, w in
                        let last = i == wakes.count - 1 && i > 0
                        HStack(spacing: 10) {
                            Avatar(text: "\((w.first ?? "").prefix(1))\((w.last ?? "").prefix(1))".uppercased(), size: 30,
                                   bg: last ? Theme.red : Theme.lime, fg: last ? .black : Theme.limeInk)
                            Text([w.first, w.last].compactMap { $0 }.joined(separator: " ")).font(.subheadline)
                            Spacer()
                            Text(T.date(w.at).map(T.time) ?? "").font(.subheadline.monospacedDigit()).foregroundStyle(i == 0 ? Theme.lime : last ? Theme.red : Theme.sub)
                        }
                    }
                    ForEach(asleep) { m in
                        HStack(spacing: 10) {
                            Avatar(text: m.initials, size: 30); Text(m.fullName).font(.subheadline).foregroundStyle(Theme.sub)
                            Spacer(); Text("Slept in").font(.subheadline).foregroundStyle(Theme.muted)
                        }
                    }
                }
            } else { Text("No ring this day").font(.footnote).foregroundStyle(Theme.sub) }
        } else { Text("Checking who got up").font(.footnote).foregroundStyle(Theme.sub) }
    }

    private func loadHistory() async {
        guard let team = store.teamID else { return }
        do { history = try await API.rpc("cc_ring_history", ["p_team": team, "p_day": day], as: [HistoryRing].self) } catch { histError = true }
    }

    private func pause(_ a: Alarm) {
        let p = !T.isPaused(a, day)
        Task {
            do { try await store.pause(a, day: day, p); store.show(p ? "Paused for \(T.dayName(day))" : "Resumed"); await store.loadState(); dismiss() }
            catch { store.show(error.localizedDescription) }
        }
    }
}
