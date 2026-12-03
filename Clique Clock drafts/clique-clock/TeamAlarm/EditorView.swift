import SwiftUI

/// Alarm editor (web editor.js, variant A). Two layouts over the same state and save logic:
/// the 3-step editor (Time → Day → Details, then "Alarm set") for new alarms, and the one-page
/// quick edit sheet (`quick`, web CQEditor.quick) for existing ones.
struct EditorView: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var rm
    let alarm: Alarm?
    let date: String?
    var quick = false

    enum Field { case title, loc }

    @State private var title = ""
    @State private var h = 7
    @State private var m = 30
    @State private var once = true
    @State private var days: [Int] = []
    @State private var dates: [String] = []
    @State private var loc = ""
    @State private var rings = true                 // Alarm (true) or Reminder (false)
    @State private var ringFor = Set<String>()      // person keys it rings for
    @State private var ringForTouched = false       // people sheet opened or Reminder → Alarm: only then send the list for an existing alarm
    @State private var sound = "default:bell"
    @State private var step = 0
    @State private var forward = true
    @State private var cm = 0
    @State private var err = ["", "", ""]
    @State private var shakes: CGFloat = 0
    @State private var saving = false
    @State private var done = false
    @State private var shownDays = ""
    @State private var askSplit = false
    @State private var askOneTime = false
    @State private var askDelete = false
    @State private var soundSheet = false
    @State private var peopleSheet = false
    @State private var ready = false
    @FocusState private var focus: Field?

    private var today: String { T.ymd(store.now()) }
    private let HERO = ["Name and time", "Day", "Details"]

    var body: some View {
        ZStack {
            BG()
            if done { doneView.transition(.scale(scale: 0.9).combined(with: .opacity)) } else if quick { quickForm } else { form }
        }
        .animation(Theme.spring, value: done)
        // the editor covers the root toast layer, so it shows its own (save errors, "Sound set to …")
        .overlay(alignment: .bottom) { ToastView().padding(.bottom, 96) }
        .onAppear(perform: setup)
        .sheet(isPresented: $soundSheet) { SoundSheet(selection: $sound).environment(store) }
        .sheet(isPresented: $peopleSheet) { PeopleSheet(selection: $ringFor).environment(store) }
        .onChange(of: ringFor) { _, v in if !v.isEmpty { err[2] = "" } }
        // only while it still repeats (a weekly alarm opened from one day)
        .confirmationDialog("Change which ones?", isPresented: $askSplit, titleVisibility: .visible) {
            Button("Just this day") { Task { await save(split: true) } }
            Button("Every week") { Task { await save(split: false) } }
        } message: { Text("This alarm repeats every week. Change only \(date.map(T.dayName) ?? "this day"), or every week?") }
        // a weekly alarm switched to Once: never wipe the series silently
        .confirmationDialog("Stop repeating?", isPresented: $askOneTime, titleVisibility: .visible) {
            Button("Make one-time") { Task { await save(split: false) } }
        } message: { Text("It becomes a one-time alarm on \(dates.count == 1 ? T.dayName(dates[0]) : T.daysText(days: [], dates: dates)).") }
        .confirmationDialog("Delete “\(alarm?.title ?? "")”?", isPresented: $askDelete, titleVisibility: .visible) {
            Button("Delete alarm", role: .destructive) { Task { if let alarm { await store.deleteAlarm(alarm); dismiss() } } }
        } message: { Text("It's removed for everyone on the team.") }
        .onDisappear { SoundPlayer.shared.stop() }
    }

    private func setup() {
        guard !ready else { return }
        ready = true
        if let a = alarm {
            title = a.title; h = a.hour; m = a.minute; once = a.days.isEmpty; days = a.days; dates = a.dates
            loc = a.location; rings = a.rings; sound = a.sound
            ringFor = Set(store.members.filter { !store.mutedPerson(a, $0) }.map(\.id))
        } else {
            dates = [date ?? T.addDays(today, 1)]
            ringFor = Set(store.members.map(\.id))   // default: everyone
        }
        let firstDate = dates.sorted().first { $0 >= today } ?? today
        let a = T.parseYmd(today), b = T.parseYmd(firstDate), cal = Calendar.current
        cm = max(0, min(11, (cal.component(.year, from: b) - cal.component(.year, from: a)) * 12 + cal.component(.month, from: b) - cal.component(.month, from: a)))
        if alarm == nil { focus = .title }
    }

    // MARK: 3-step layout

    private var form: some View {
        VStack(alignment: .leading, spacing: 0) {
            // header panel: the web .tf gradient with grain, under the status bar
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Button("Cancel") { dismiss() }.font(.body.weight(.semibold))
                    Spacer()
                    Text("STEP \(step + 1) OF 3").font(Theme.kicker).tracking(1).foregroundStyle(Theme.sub)
                }
                Text(HERO[step]).font(Theme.display(40)).padding(.top, 18).contentTransition(.opacity)
                HStack(spacing: 6) { ForEach(0..<3, id: \.self) { i in Capsule().fill(i <= step ? Theme.lime : .black.opacity(0.25)).frame(height: 4) } }
                    .padding(.top, 14).accessibilityHidden(true)
            }
            .padding(.horizontal, 20).padding(.top, 8).padding(.bottom, 22)
            .background(HeaderFill().clipShape(UnevenRoundedRectangle(bottomLeadingRadius: 28, bottomTrailingRadius: 28)).ignoresSafeArea(edges: .top))
            ZStack {
                Group {
                    switch step {
                    case 0: timePage
                    case 1: dayPage
                    default: detailsPage
                    }
                }
                .id(step)
                .transition(rm ? .opacity : .asymmetric(insertion: .move(edge: forward ? .trailing : .leading).combined(with: .opacity),
                                                       removal: .move(edge: forward ? .leading : .trailing).combined(with: .opacity)))
            }
            .frame(maxHeight: .infinity, alignment: .top)
            .padding(.top, 22).padding(.horizontal, 20)
            HStack(spacing: 12) {
                if step > 0 { Button("Back") { go(step - 1) }.buttonStyle(.ghost).transition(.move(edge: .leading).combined(with: .opacity)) }
                Button(saving ? "Setting alarm" : step == 2 ? "Set alarm" : "Next", action: next).buttonStyle(.lime).disabled(saving)
            }
            .animation(Theme.spring, value: step)
            .padding(.horizontal, 20).padding(.bottom, 20)
        }
        .ignoresSafeArea(.keyboard, edges: .bottom)   // the keyboard covers the footer instead of pushing the header off screen
    }

    // MARK: quick edit layout (one scrolling page, Save pinned)

    private var quickForm: some View {
        VStack(spacing: 0) {
            HStack {
                Text("Edit alarm").font(Theme.display(24))
                Spacer()
                Button { dismiss() } label: {
                    Image(systemName: "xmark").font(.body.weight(.bold)).foregroundStyle(.white)
                        .frame(width: 44, height: 44).glassEffect(.regular.interactive(), in: .circle)
                }
                .accessibilityLabel("Close")
            }
            .padding(.horizontal, 20).padding(.top, 18).padding(.bottom, 6)
            ScrollView {
                VStack(alignment: .leading, spacing: 10) {
                    titleField
                    label("Time", required: true).padding(.top, 10)
                    timeWheels
                    label("Day", required: true).padding(.top, 6)
                    dayPage
                    detailsFields.padding(.top, 6)
                }
                .padding(.horizontal, 20).padding(.bottom, 24)
            }
            .scrollIndicators(.hidden)
            .scrollDismissesKeyboard(.interactively)
            .safeAreaInset(edge: .bottom) {
                Button(saving ? "Saving" : "Save") { quickSave() }.buttonStyle(.lime).disabled(saving)
                    .padding(.horizontal, 20).padding(.top, 10).padding(.bottom, 12)
                    .background(Theme.bg)   // solid, so the page never shows through the pinned button
            }
        }
    }

    private func quickSave() {
        focus = nil
        for i in 0..<3 where !valid(i) { return }
        submit()
    }

    private func go(_ n: Int) {
        focus = nil
        forward = n > step
        Haptic.tap()
        withAnimation(Theme.spring) { step = n }
    }

    private func valid(_ s: Int) -> Bool {
        if s == 0 && Names.tidy(title).isEmpty { fail(0, "Give the alarm a name"); return false }
        if s == 1 && (once ? dates.isEmpty : days.isEmpty) { fail(1, once ? "Pick at least one date" : "Pick at least one day"); return false }
        if s == 2 && rings && ringFor.isEmpty { fail(2, "Pick at least one person, or make it a reminder"); return false }
        return true
    }
    private func fail(_ i: Int, _ msg: String) { err[i] = msg; Haptic.error(); withAnimation(.linear(duration: 0.4)) { shakes += 1 } }

    private func next() {
        guard valid(step) else { return }
        if step < 2 { return go(step + 1) }
        for i in 0..<3 where !valid(i) { return go(i) }
        submit()
    }

    /// The repeat prompts (web editor.js finish): ask "which ones" only while it still repeats.
    private func submit() {
        if let a = alarm, !a.days.isEmpty {
            if once { askOneTime = true; return }
            // ask only when the schedule itself changed (time, days or dates); a title or sound edit applies to every week
            let changed = h != a.hour || m != a.minute || Set(days) != Set(a.days) || Set(dates) != Set(a.dates)
            if changed, let date, T.occursOn(a, date) { askSplit = true; return }
        }
        Task { await save(split: false) }
    }

    private func save(split: Bool) async {
        saving = true
        let d = once ? [] : days.sorted(), ds = once ? dates.sorted() : []
        // null keeps the server's list, so people who joined later aren't silently muted
        let people: [String]? = alarm == nil || ringForTouched ? store.members.map(\.id).filter(ringFor.contains) : nil
        do {
            if split, let a = alarm, let date {
                try await store.pause(a, day: date, true)
                try await store.saveAlarm(id: nil, title: Names.tidy(title), hour: h, minute: m, days: [], dates: [date], location: Names.tidy(loc),
                                          rings: rings, ringFor: store.members.map(\.id).filter(ringFor.contains), sound: sound)   // the new one-time copy
            } else {
                try await store.saveAlarm(id: alarm?.id, title: Names.tidy(title), hour: h, minute: m, days: d, dates: ds, location: Names.tidy(loc),
                                          rings: rings, ringFor: people, sound: sound)
            }
            shownDays = split ? T.daysText(days: [], dates: [date ?? ""]) : T.daysText(days: d, dates: ds)
            SoundPlayer.shared.stop()
            Haptic.success()
            if quick { store.show("Alarm saved"); dismiss() } else { done = true }
        } catch {
            store.show("Couldn't save: \(error.localizedDescription)")
        }
        saving = false
    }

    // MARK: fields

    /// Whole rounded field lights up lime while focused (web .grp:has(input:focus-visible)); red wins on error.
    private func ring(_ f: Field?, bad: Bool = false) -> some View {
        RoundedRectangle(cornerRadius: 14).strokeBorder(bad ? Theme.red : f != nil && focus == f ? Theme.lime : .clear, lineWidth: 2)
            .animation(.easeOut(duration: 0.15), value: focus)
    }

    private var titleField: some View {
        VStack(alignment: .leading, spacing: 10) {
            label("Title", required: true)
            TextField("", text: $title, prompt: Text("Morning lift").foregroundStyle(Theme.muted))
                .font(.title3.weight(.semibold)).submitLabel(.done).focused($focus, equals: .title).onSubmit { focus = nil }
                .padding(.horizontal, 16).frame(height: 54)
                .background(Theme.surface, in: .rect(cornerRadius: 14))
                .overlay(ring(.title, bad: !err[0].isEmpty))
                .modifier(Shake(animatableData: err[0].isEmpty ? 0 : shakes))
                .onChange(of: title) { _, v in if v.count > 40 { title = String(v.prefix(40)) }; if !v.isEmpty { err[0] = "" } }
            if !err[0].isEmpty || !quick { Text(err[0]).font(.footnote.weight(.medium)).foregroundStyle(Theme.red) }
        }
    }

    // MARK: step 1: name and time

    private var timePage: some View {
        VStack(alignment: .leading, spacing: 10) {
            titleField
            label("Time", required: true).padding(.top, 6)
            timeWheels
        }
    }

    private var timeWheels: some View {
        HStack(spacing: 0) {
            Spacer()
            LEDWheel(value: Binding(get: { h % 12 }, set: { h = $0 + (h >= 12 ? 12 : 0) }), count: 12, side: -1,
                     text: { String(format: "%02d", $0 == 0 ? 12 : $0) }, label: { "\($0 == 0 ? 12 : $0) o'clock" }, name: "Hour")
            LED(text: ":", d: 6, g: 2.3).padding(.horizontal, 8)
            LEDWheel(value: $m, count: 60, side: 1, text: { String(format: "%02d", $0) }, label: { "\($0) minutes" }, name: "Minute")
            VStack(spacing: 18) {
                ForEach([false, true], id: \.self) { pm in
                    Button { if (h >= 12) != pm { h = h % 12 + (pm ? 12 : 0); Haptic.tap() } } label: {
                        LED(text: pm ? "PM" : "AM", d: 3.6, g: 1.6, on: (h >= 12) == pm ? .white : .white.opacity(0.22), off: .clear)
                            .padding(8).contentShape(.rect)
                    }
                    .accessibilityLabel(pm ? "PM" : "AM").accessibilityAddTraits((h >= 12) == pm ? .isSelected : [])
                }
            }
            .padding(.leading, 14)
            .animation(.easeOut(duration: 0.2), value: h >= 12)
            Spacer()
        }
    }

    // MARK: step 2: day

    private var dayPage: some View {
        VStack(alignment: .leading, spacing: 16) {
            Picker("Once or repeat", selection: Binding(get: { once }, set: { v in
                once = v
                if !v && days.isEmpty { days = Array(Set(dates.map(T.weekday))) }   // carry picked dates over
                if v && dates.isEmpty { dates = [date ?? T.date(alarm?.next).map { T.ymd($0) } ?? T.addDays(today, 1)] }
                err[1] = ""
            }).animation(Theme.spring)) {
                Text("Once").tag(true); Text("Repeat").tag(false)
            }
            .pickerStyle(.segmented)
            if once { calendarPicker } else { weekdays }
            if !err[1].isEmpty || !quick {
                Text(err[1]).font(.footnote.weight(.medium)).foregroundStyle(Theme.red).modifier(Shake(animatableData: err[1].isEmpty ? 0 : shakes))
            }
        }
    }

    private var calendarPicker: some View {
        let cal = Calendar.current, base = T.parseYmd(String(today.prefix(8)) + "01")
        let first = cal.date(byAdding: .month, value: cm, to: base)!
        let y = cal.component(.year, from: first), mo = cal.component(.month, from: first)
        let lead = (cal.component(.weekday, from: first) + 5) % 7, n = cal.range(of: .day, in: .month, for: first)!.count
        return VStack(spacing: 10) {
            HStack {
                Button { withAnimation(Theme.spring) { cm -= 1 } } label: { Image(systemName: "chevron.left").frame(width: 40, height: 40) }
                    .disabled(cm <= 0).accessibilityLabel("Previous month")
                Spacer()
                Text("\(T.MONTHS[mo - 1]) \(String(y))").font(Theme.display(18)).contentTransition(.numericText())
                Spacer()
                Button { withAnimation(Theme.spring) { cm += 1 } } label: { Image(systemName: "chevron.right").frame(width: 40, height: 40) }
                    .disabled(cm >= 11).accessibilityLabel("Next month")
            }
            .font(.body.weight(.semibold))
            HStack(spacing: 0) { ForEach(Array("MTWTFSS").indices, id: \.self) { i in Text(String(Array("MTWTFSS")[i])).font(.caption.weight(.bold)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity) } }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 7), spacing: 6) {
                ForEach(0..<lead, id: \.self) { _ in Color.clear.frame(height: 40) }
                ForEach(1...n, id: \.self) { d in
                    let k = String(format: "%04d-%02d-%02d", y, mo, d), on = dates.contains(k), past = k < today
                    Button {
                        if on { dates.removeAll { $0 == k } } else { dates.append(k) }
                        err[1] = ""; Haptic.tap()
                    } label: {
                        Text("\(d)").font(.system(size: 16, weight: on ? .heavy : .semibold, design: .rounded))
                            .foregroundStyle(on ? Theme.limeInk : k == today ? Theme.lime : .white)
                            .frame(maxWidth: .infinity).frame(height: 40)
                            .background(on ? Theme.lime : .clear, in: .circle)
                            .overlay(Circle().strokeBorder(k == today && !on ? Theme.lime.opacity(0.5) : .clear, lineWidth: 1.5))
                            .scaleEffect(on ? 1 : 0.94)
                            .animation(Theme.pop, value: on)
                    }
                    .buttonStyle(.plain)
                    .disabled(past).opacity(past ? 0.3 : 1)
                    .accessibilityLabel(T.longDay(k)).accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            .id(cm)
        }
        .padding(12)
        .background(Theme.surface, in: .rect(cornerRadius: 22))
    }

    private var weekdays: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 6) {
                ForEach([1, 2, 3, 4, 5, 6, 0], id: \.self) { d in
                    let on = days.contains(d)
                    Button {
                        if on { days.removeAll { $0 == d } } else { days.append(d) }
                        err[1] = ""; Haptic.tap()
                    } label: {
                        Text(String(T.DAYS[d].prefix(1))).font(Theme.display(17))
                            .foregroundStyle(on ? Theme.limeInk : .white)
                            .frame(maxWidth: .infinity).aspectRatio(1, contentMode: .fit)
                            .background(on ? Theme.lime : Theme.surface2, in: .circle)
                            .animation(Theme.pop, value: on)
                    }
                    .buttonStyle(.press)
                    .accessibilityLabel(T.LONGDAYS[d]).accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            Text(days.isEmpty ? "Pick the days it repeats" : "Every week: \(T.daysText(days: days, dates: []))")
                .font(.subheadline).foregroundStyle(Theme.sub).contentTransition(.opacity)
        }
    }

    // MARK: step 3: details

    private var detailsPage: some View {
        ScrollView { detailsFields }.scrollIndicators(.hidden)
    }

    private var detailsFields: some View {
        VStack(alignment: .leading, spacing: 10) {
            label("Location", required: false)
            TextField("", text: $loc, prompt: Text("Optional").foregroundStyle(Theme.muted))
                .focused($focus, equals: .loc).submitLabel(.done).onSubmit { focus = nil }
                .padding(.horizontal, 16).frame(height: 52)
                .background(Theme.surface, in: .rect(cornerRadius: 14))
                .overlay(ring(.loc))
                .onChange(of: loc) { _, v in if v.count > 40 { loc = String(v.prefix(40)) } }
            label("Ringing", required: false).padding(.top, 10)
            Picker("Alarm or reminder", selection: $rings.animation(Theme.spring)) {
                Text("Alarm").tag(true); Text("Reminder").tag(false)
            }
            .pickerStyle(.segmented)
            .onChange(of: rings) { _, v in Haptic.tap(); err[2] = ""; if v { ringForTouched = true } }
            if rings {
                Button { focus = nil; ringForTouched = true; peopleSheet = true } label: {
                    HStack(spacing: 10) {
                        Text("Rings for").font(.body.weight(.semibold))
                        Spacer()
                        FaceStack(people: store.members.filter { ringFor.contains($0.id) }, everyone: !store.members.isEmpty && store.members.allSatisfy { ringFor.contains($0.id) })
                        Image(systemName: "chevron.right").font(.footnote.weight(.bold)).foregroundStyle(Theme.muted)
                    }
                    .foregroundStyle(.white).padding(.horizontal, 16).frame(height: 56)
                    .background(Theme.surface, in: .rect(cornerRadius: 14))
                    .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(err[2].isEmpty ? .clear : Theme.red, lineWidth: 2))
                    .modifier(Shake(animatableData: err[2].isEmpty ? 0 : shakes))
                }
                .buttonStyle(.press)
                .accessibilityLabel("Rings for")
                .accessibilityValue(ringForText)
                .transition(.opacity.combined(with: .move(edge: .top)))
                if !err[2].isEmpty { Text(err[2]).font(.footnote.weight(.medium)).foregroundStyle(Theme.red) }
                Button { focus = nil; soundSheet = true } label: {
                    HStack {
                        Text("Sound").font(.body.weight(.semibold))
                        Spacer()
                        Text(Sounds.name(sound)).foregroundStyle(Theme.sub).lineLimit(1)
                        Image(systemName: "chevron.right").font(.footnote.weight(.bold)).foregroundStyle(Theme.muted)
                    }
                    .foregroundStyle(.white).padding(.horizontal, 16).frame(height: 52)
                    .background(Theme.surface, in: .rect(cornerRadius: 14))
                }
                .buttonStyle(.press).padding(.top, 4)
                .transition(.opacity.combined(with: .move(edge: .top)))
            } else {
                Text("Shows on the schedule, no sound.").font(.footnote).foregroundStyle(Theme.sub)
            }
            if alarm != nil {
                Button("Delete alarm", role: .destructive) { askDelete = true }
                    .font(.body.weight(.semibold)).foregroundStyle(Theme.red).frame(maxWidth: .infinity).padding(.top, 30)
            }
        }
    }

    private var ringForText: String {
        let p = store.members.filter { ringFor.contains($0.id) }
        return p.count == store.members.count ? "Everyone" : p.isEmpty ? "No one" : p.map(\.fullName).joined(separator: ", ")
    }

    private func label(_ s: String, required: Bool) -> some View {
        HStack(spacing: 4) {
            Text(s).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.sub)
            if required { Text("*").foregroundStyle(Theme.lime).accessibilityHidden(true) }
        }
    }

    // MARK: done

    private var doneView: some View {
        VStack(spacing: 14) {
            Spacer()
            Image(systemName: "checkmark").font(.system(size: 44, weight: .bold)).foregroundStyle(Theme.limeInk)
                .frame(width: 96, height: 96).background(Theme.lime, in: .circle)
                .symbolEffect(.bounce, value: done)
            Text("Alarm set").font(Theme.display(34))
            VStack(spacing: 4) {
                Text(Names.tidy(title)).font(.body.weight(.bold))
                Text("\(T.time(h, m)) · \(shownDays)").foregroundStyle(Theme.sub)
            }
            Spacer()
            Button("Done") { dismiss() }.buttonStyle(.lime)
        }
        .padding(20)
    }
}

/// Up to 3 overlapping faces + "+N", or "Everyone".
struct FaceStack: View {
    let people: [Member]
    let everyone: Bool
    var body: some View {
        if everyone {
            Text("Everyone").foregroundStyle(Theme.sub)
        } else if people.isEmpty {
            Text("No one").foregroundStyle(Theme.red)
        } else {
            HStack(spacing: -9) {
                ForEach(people.prefix(3)) { p in
                    Avatar(text: p.initials, size: 30, bg: Theme.lime, fg: Theme.limeInk).overlay(Circle().stroke(Theme.surface, lineWidth: 2.5))
                }
                if people.count > 3 {
                    Text("+\(people.count - 3)").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white)
                        .padding(.horizontal, 8).frame(height: 30).background(Theme.surface2, in: .capsule)
                        .overlay(Capsule().stroke(Theme.surface, lineWidth: 2.5))
                }
            }
            .accessibilityHidden(true)
        }
    }
}

/// Who the alarm rings for: "Everyone", then each person with a radio on the left.
struct PeopleSheet: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @Binding var selection: Set<String>

    var body: some View {
        let all = store.members.map(\.id), everyone = !all.isEmpty && all.allSatisfy(selection.contains)
        NavigationStack {
            List {
                Section {
                    row(on: everyone, label: "Everyone", sub: "\(all.count) \(all.count == 1 ? "person" : "people")", avatar: nil) {
                        selection = everyone ? [] : Set(all)
                    }
                } footer: {
                    if selection.isEmpty { Text("Pick at least one person, or make it a reminder.").foregroundStyle(Theme.red) }
                }
                Section("People") {
                    ForEach(store.members) { m in
                        row(on: selection.contains(m.id), label: m.fullName + (store.isMe(m) ? " (you)" : ""), sub: m.role.capitalized, avatar: m.initials) {
                            if selection.contains(m.id) { selection.remove(m.id) } else { selection.insert(m.id) }
                        }
                    }
                }
            }
            .navigationTitle("Rings for").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
    }

    private func row(on: Bool, label: String, sub: String, avatar: String?, toggle: @escaping () -> Void) -> some View {
        Button { Haptic.tap(); withAnimation(Theme.pop) { toggle() } } label: {
            HStack(spacing: 12) {
                Image(systemName: on ? "checkmark.circle.fill" : "circle").font(.title2)
                    .foregroundStyle(on ? Theme.lime : Theme.muted).contentTransition(.symbolEffect(.replace))
                if let avatar { Avatar(text: avatar, size: 34, bg: Theme.lime, fg: Theme.limeInk) }
                VStack(alignment: .leading, spacing: 2) {
                    Text(label).font(.body.weight(.semibold)).foregroundStyle(.white)
                    Text(sub).font(.caption).foregroundStyle(Theme.sub)
                }
                Spacer()
            }
            .contentShape(.rect)
        }
        .accessibilityLabel(label).accessibilityAddTraits(on ? [.isSelected] : [])
    }
}

/// LED digits on a wheel: higher values above the centre, drag 1:1, flick carries on, eases onto the nearest value.
struct LEDWheel: View {
    @Binding var value: Int
    let count: Int
    let side: CGFloat
    let text: (Int) -> String
    let label: (Int) -> String
    let name: String
    @State private var pos: Double?
    @GestureState private var dragging = false
    private let row: CGFloat = 60

    var body: some View {
        let p = pos ?? Double(value)
        VStack(spacing: 0) {
            Button { step(1) } label: { Image(systemName: "chevron.up").font(.body.weight(.bold)).foregroundStyle(Theme.sub).frame(width: 60, height: 32) }
                .accessibilityHidden(true)
            ZStack {
                ForEach(-3...3, id: \.self) { o in
                    let idx = Int(p.rounded()) + o, dd = Double(idx) - p, ad = abs(dd)
                    LED(text: text(((idx % count) + count) % count), d: 6, g: 2.3)
                        .scaleEffect(max(0.38, 1 - 0.26 * ad))
                        .opacity(ad > 1.6 ? 0 : max(0, 1 - 0.3 * ad))
                        .offset(x: side * 6 * dd * dd, y: -dd * row)
                }
            }
            .frame(width: 100, height: 220).clipped().contentShape(.rect)
            .gesture(DragGesture(minimumDistance: 2).onChanged { v in
                if pos == nil { pos = Double(value) }
                let np = Double(value) + v.translation.height / row
                if Int(np.rounded()) != Int((pos ?? np).rounded()) { Haptic.tap() }
                pos = np
            }.onEnded { v in
                let target = (Double(value) + v.predictedEndTranslation.height / row).rounded()
                withAnimation(.spring(response: 0.38, dampingFraction: 0.9)) { pos = target }
                let wrapped = ((Int(target) % count) + count) % count
                Task { try? await Task.sleep(for: .milliseconds(380)); value = wrapped; pos = nil }
            })
            Button { step(-1) } label: { Image(systemName: "chevron.down").font(.body.weight(.bold)).foregroundStyle(Theme.sub).frame(width: 60, height: 32) }
                .accessibilityHidden(true)
        }
        .accessibilityElement()
        .accessibilityLabel(name)
        .accessibilityValue(label(value))
        .accessibilityAdjustableAction { d in step(d == .increment ? 1 : -1) }
    }

    private func step(_ n: Int) {
        Haptic.tap()
        let target = Double(value + n)
        withAnimation(.spring(response: 0.3, dampingFraction: 0.9)) { pos = target }
        Task { try? await Task.sleep(for: .milliseconds(300)); value = ((value + n) % count + count) % count; pos = nil }
    }
}
