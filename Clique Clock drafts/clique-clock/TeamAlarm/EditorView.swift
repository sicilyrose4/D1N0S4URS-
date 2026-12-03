import SwiftUI

/// Alarm editor (web editor.js, variant A): Time → Day → Details, then "Alarm set".
struct EditorView: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var rm
    let alarm: Alarm?
    let date: String?

    @State private var title = ""
    @State private var h = 7
    @State private var m = 30
    @State private var once = true
    @State private var days: [Int] = []
    @State private var dates: [String] = []
    @State private var loc = ""
    @State private var rings = true
    @State private var me = true
    @State private var sound = "default:bell"
    @State private var step = 0
    @State private var forward = true
    @State private var cm = 0
    @State private var err = ["", ""]
    @State private var shakes: CGFloat = 0
    @State private var saving = false
    @State private var done = false
    @State private var shownDays = ""
    @State private var askSplit = false
    @State private var askDelete = false
    @State private var soundSheet = false
    @State private var ready = false
    @FocusState private var titleFocus: Bool

    private var today: String { T.ymd(store.now()) }
    private let HERO = ["Name and time", "Day", "Details"]

    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            if done { doneView.transition(.scale(scale: 0.9).combined(with: .opacity)) } else { form }
        }
        .animation(Theme.spring, value: done)
        .onAppear(perform: setup)
        .sheet(isPresented: $soundSheet) { SoundSheet(selection: $sound).environment(store) }
        .confirmationDialog("This alarm repeats", isPresented: $askSplit, titleVisibility: .visible) {
            Button("This one only") { Task { await save(split: true) } }
            Button("All future ones") { Task { await save(split: false) } }
        } message: { Text("Change only \(date.map(T.longDay) ?? ""), or this and every one after it?") }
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
            loc = a.location; rings = a.rings; me = !store.myDeviceIds.contains { a.muted.contains($0) }; sound = a.sound
        } else {
            dates = [date ?? T.addDays(today, 1)]
        }
        let firstDate = dates.sorted().first { $0 >= today } ?? today
        let a = T.parseYmd(today), b = T.parseYmd(firstDate), cal = Calendar.current
        cm = max(0, min(11, (cal.component(.year, from: b) - cal.component(.year, from: a)) * 12 + cal.component(.month, from: b) - cal.component(.month, from: a)))
        if alarm == nil { titleFocus = true }
    }

    // MARK: layout

    private var form: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Button("Cancel") { dismiss() }.font(.body.weight(.semibold))
                Spacer()
                Text("STEP \(step + 1) OF 3").font(Theme.kicker).tracking(1).foregroundStyle(Theme.sub)
            }
            Text(HERO[step]).font(Theme.display(40)).padding(.top, 18).contentTransition(.opacity)
            HStack(spacing: 6) { ForEach(0..<3, id: \.self) { i in Capsule().fill(i <= step ? Theme.lime : .white.opacity(0.12)).frame(height: 4) } }
                .padding(.top, 14).accessibilityHidden(true)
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
            .padding(.top, 22)
            HStack(spacing: 12) {
                if step > 0 { Button("Back") { go(step - 1) }.buttonStyle(.ghost).transition(.move(edge: .leading).combined(with: .opacity)) }
                Button(saving ? "Setting alarm" : step == 2 ? "Set alarm" : "Next", action: next).buttonStyle(.lime).disabled(saving)
            }
            .animation(Theme.spring, value: step)
        }
        .padding(20)
        .ignoresSafeArea(.keyboard, edges: .bottom)   // the keyboard covers the footer instead of pushing the header off screen
    }

    private func go(_ n: Int) {
        titleFocus = false
        forward = n > step
        Haptic.tap()
        withAnimation(Theme.spring) { step = n }
    }

    private func valid(_ s: Int) -> Bool {
        if s == 0 && Names.tidy(title).isEmpty { fail(0, "Give the alarm a name"); return false }
        if s == 1 && (once ? dates.isEmpty : days.isEmpty) { fail(1, once ? "Pick at least one date" : "Pick at least one day"); return false }
        return true
    }
    private func fail(_ i: Int, _ msg: String) { err[i] = msg; Haptic.error(); withAnimation(.linear(duration: 0.4)) { shakes += 1 } }

    private func next() {
        guard valid(step) else { return }
        if step < 2 { return go(step + 1) }
        for i in 0..<2 where !valid(i) { return go(i) }
        if let a = alarm, !a.days.isEmpty, let date, T.occursOn(a, date) { askSplit = true } else { Task { await save(split: false) } }
    }

    private func save(split: Bool) async {
        saving = true
        let d = once ? [] : days.sorted(), ds = once ? dates.sorted() : []
        do {
            if split, let a = alarm, let date {
                try await store.pause(a, day: date, true)
                try await store.saveAlarm(id: nil, title: Names.tidy(title), hour: h, minute: m, days: [], dates: [date], location: Names.tidy(loc),
                                          rings: rings, ringMe: me, sound: sound)
            } else {
                try await store.saveAlarm(id: alarm?.id, title: Names.tidy(title), hour: h, minute: m, days: d, dates: ds, location: Names.tidy(loc),
                                          rings: rings, ringMe: me, sound: sound)
            }
            shownDays = split ? T.daysText(days: [], dates: [date ?? ""]) : T.daysText(days: d, dates: ds)
            SoundPlayer.shared.stop()
            Haptic.success()
            done = true
        } catch {
            store.show("Couldn't save: \(error.localizedDescription)")
        }
        saving = false
    }

    // MARK: step 1: name and time

    private var timePage: some View {
        VStack(alignment: .leading, spacing: 10) {
            label("Title", required: true)
            TextField("", text: $title, prompt: Text("Morning lift").foregroundStyle(Theme.muted))
                .font(.title3.weight(.semibold)).submitLabel(.done).focused($titleFocus).onSubmit { titleFocus = false }
                .padding(.horizontal, 16).frame(height: 54)
                .background(.white.opacity(0.06), in: .rect(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(err[0].isEmpty ? .clear : Theme.red, lineWidth: 1.5))
                .modifier(Shake(animatableData: err[0].isEmpty ? 0 : shakes))
                .onChange(of: title) { _, v in if v.count > 40 { title = String(v.prefix(40)) }; if !v.isEmpty { err[0] = "" } }
            Text(err[0]).font(.footnote.weight(.medium)).foregroundStyle(Theme.red)
            label("Time", required: true).padding(.top, 6)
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
    }

    // MARK: step 2: day

    private var dayPage: some View {
        VStack(alignment: .leading, spacing: 16) {
            Picker("Once or repeat", selection: Binding(get: { once }, set: { v in
                once = v
                if !v && days.isEmpty { days = Array(Set(dates.map(T.weekday))) }   // carry picked dates over
                err[1] = ""
            }).animation(Theme.spring)) {
                Text("Once").tag(true); Text("Repeat").tag(false)
            }
            .pickerStyle(.segmented)
            if once { calendarPicker } else { weekdays }
            Text(err[1]).font(.footnote.weight(.medium)).foregroundStyle(Theme.red).modifier(Shake(animatableData: err[1].isEmpty ? 0 : shakes))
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
        .glassEffect(.regular, in: .rect(cornerRadius: 22))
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
                            .background(on ? Theme.lime : .white.opacity(0.07), in: .circle)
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

    private var ringFor: Binding<Int> {
        Binding(get: { !rings ? 2 : me ? 0 : 1 }, set: { v in rings = v != 2; if rings { me = v == 0 }; Haptic.tap() })
    }

    private var detailsPage: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                label("Location", required: false)
                TextField("", text: $loc, prompt: Text("Optional").foregroundStyle(Theme.muted))
                    .padding(.horizontal, 16).frame(height: 52)
                    .background(.white.opacity(0.06), in: .rect(cornerRadius: 14))
                    .onChange(of: loc) { _, v in if v.count > 40 { loc = String(v.prefix(40)) } }
                label("Rings for", required: false).padding(.top, 10)
                Picker("Rings for", selection: ringFor.animation(Theme.spring)) {
                    Text("Everyone").tag(0); Text("Everyone but me").tag(1); Text("No one").tag(2)
                }
                .pickerStyle(.segmented)
                Text("No one: an event. Shows on the schedule, no sound.").font(.footnote).foregroundStyle(Theme.sub)
                if rings {
                    Button { soundSheet = true } label: {
                        HStack {
                            Text("Sound").font(.body.weight(.semibold))
                            Spacer()
                            Text(Sounds.name(sound)).foregroundStyle(Theme.sub)
                            Image(systemName: "chevron.right").font(.footnote.weight(.bold)).foregroundStyle(Theme.muted)
                        }
                        .foregroundStyle(.white).padding(.horizontal, 16).frame(height: 52)
                        .background(.white.opacity(0.06), in: .rect(cornerRadius: 14))
                    }
                    .buttonStyle(.press).padding(.top, 8)
                    .transition(.opacity.combined(with: .move(edge: .top)))
                }
                if alarm != nil {
                    Button("Delete alarm", role: .destructive) { askDelete = true }
                        .font(.body.weight(.semibold)).foregroundStyle(Theme.red).frame(maxWidth: .infinity).padding(.top, 30)
                }
            }
        }
        .scrollIndicators(.hidden)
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

/// Default sounds by genre, plus the team's own sounds (made on the web). Tap to pick, play to preview.
struct SoundSheet: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @Binding var selection: String
    @State private var custom: [TeamSound] = []
    @State private var playing: String?

    var body: some View {
        NavigationStack {
            List {
                ForEach(["Classic", "Hype", "Chill"], id: \.self) { g in
                    Section(g) { ForEach(Sounds.list.filter { $0.genre == g }) { s in row(s.ref, s.name, s.sub) } }
                }
                if !custom.isEmpty {
                    Section("Your team's sounds") { ForEach(custom) { s in row("custom:\(s.id)", s.name, s.set_by.map { "By \($0)" }) } }
                }
            }
            .navigationTitle("Sound").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
        .presentationDetents([.large])
        .task { if let t = store.teamID { custom = (try? await API.rpc("cc_list_sounds", ["p_team": t], as: [TeamSound].self)) ?? [] } }
        .onDisappear { SoundPlayer.shared.stop() }
    }

    private func row(_ ref: String, _ name: String, _ sub: String?) -> some View {
        HStack(spacing: 14) {
            Button {
                SoundPlayer.shared.preview(ref, team: store.teamID)
                playing = playing == ref ? nil : ref
            } label: {
                Image(systemName: playing == ref ? "pause.fill" : "play.fill").font(.footnote).foregroundStyle(Theme.limeInk)
                    .frame(width: 32, height: 32).background(Theme.lime, in: .circle)
                    .contentTransition(.symbolEffect(.replace))
            }
            .buttonStyle(.borderless).accessibilityLabel("Preview \(name)")
            VStack(alignment: .leading, spacing: 2) {
                Text(name).font(.body.weight(.semibold))
                if let sub { Text(sub).font(.caption).foregroundStyle(Theme.sub) }
            }
            Spacer()
            if selection == ref { Image(systemName: "checkmark").font(.body.weight(.bold)).foregroundStyle(Theme.lime) }
        }
        .contentShape(.rect)
        .onTapGesture { selection = ref; Haptic.tap() }
        .accessibilityAddTraits(selection == ref ? [.isSelected, .isButton] : .isButton)
    }
}
