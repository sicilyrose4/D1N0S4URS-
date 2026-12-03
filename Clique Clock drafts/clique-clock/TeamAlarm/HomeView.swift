import SwiftUI

/// Three tabs + a separate lime "+" for owners and editors. TabView keeps each tab's state;
/// the bar is our own glass capsule because the system bar can't hold a separate lime button.
struct MainView: View {
    @Environment(Store.self) private var store

    var body: some View {
        @Bindable var store = store
        TabView(selection: $store.tab) {
            ForEach([MainTab.home, .schedule, .settings], id: \.self) { t in
                Group {
                    switch t {
                    case .home: HomeView()
                    case .schedule: ScheduleView()
                    default: SettingsView()
                    }
                }
                .safeAreaInset(edge: .bottom) { Color.clear.frame(height: 64) }
                .toolbarVisibility(.hidden, for: .tabBar)
                .tag(t)
            }
        }
        .overlay(alignment: .bottom) { NavBar().padding(.horizontal, 20).padding(.bottom, 2) }
        .fullScreenCover(item: $store.editor) { r in EditorView(alarm: r.alarm, date: r.date).environment(store) }
        .sheet(item: $store.sheet) { s in
            NavigationStack {
                Group {
                    switch s {
                    case .join(let c): JoinView(initial: c)
                    case .create: CreateView()
                    }
                }
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { store.sheet = nil } } }
            }
            .environment(store)
        }
    }
}

struct NavBar: View {
    @Environment(Store.self) private var store
    @Namespace private var ns

    var body: some View {
        GlassEffectContainer(spacing: 12) {
            HStack(spacing: 12) {
                HStack(spacing: 0) {
                    ForEach([(MainTab.home, "house.fill", "Home"), (.schedule, "calendar", "Schedule"), (.settings, "gearshape.fill", "Settings")], id: \.0) { t, icon, label in
                        Button {
                            if store.tab == t, t == .home { withAnimation(Theme.spring) { store.homePage = store.homeAlarms.first?.id } }
                            withAnimation(Theme.spring) { store.tab = t }
                            Haptic.tap()
                        } label: {
                            Image(systemName: icon).font(.system(size: 21, weight: .semibold))
                                .foregroundStyle(store.tab == t ? Theme.lime : .white.opacity(0.75))
                                .frame(maxWidth: .infinity).frame(height: 50)
                                .background { if store.tab == t { Capsule().fill(.white.opacity(0.1)).matchedGeometryEffect(id: "sel", in: ns) } }
                                .contentShape(.rect)
                        }
                        .buttonStyle(.press)
                        .accessibilityLabel(label).accessibilityAddTraits(store.tab == t ? .isSelected : [])
                    }
                }
                .padding(5)
                .glassEffect(.regular.interactive(), in: .capsule)
                if store.canEdit {
                    Button { Haptic.tap(); store.editor = EditorRoute(alarm: nil, date: nil) } label: {
                        Image(systemName: "plus").font(.system(size: 24, weight: .bold)).foregroundStyle(Theme.limeInk)
                            .frame(width: 60, height: 60)
                            .glassEffect(.regular.tint(Theme.lime).interactive(), in: .circle)
                    }
                    .buttonStyle(.press)
                    .accessibilityLabel("New alarm")
                    .transition(.scale.combined(with: .opacity))
                }
            }
        }
        .animation(Theme.spring, value: store.canEdit)
    }
}

/// Team pill (switcher menu) + settings, in their own glass containers.
struct TeamBar: View {
    @Environment(Store.self) private var store
    var body: some View {
        HStack {
            Menu {
                ForEach(store.teams) { t in
                    Button { store.switchTeam(t.id) } label: {
                        Label("\(t.name)", systemImage: t.id == store.teamID ? "checkmark" : "")
                        Text("\((t.role ?? "member").capitalized) · \(t.alarms ?? 0) \(t.alarms == 1 ? "alarm" : "alarms") · \(t.members ?? 0) \(t.members == 1 ? "person" : "people")")
                    }
                }
                Divider()
                Button { store.sheet = .join("") } label: { Label("Join with a code", systemImage: "plus") }
                Button { store.sheet = .create } label: { Label("Create a team", systemImage: "plus") }
            } label: {
                HStack(spacing: 10) {
                    Badge(name: store.team?.name ?? "", logo: store.team?.logo, size: 32)
                    Text(store.team?.name ?? "").font(Theme.display(17, .bold)).lineLimit(1).foregroundStyle(.white)
                    Image(systemName: "chevron.down").font(.caption.weight(.bold)).foregroundStyle(Theme.sub)
                }
                .padding(.leading, 6).padding(.trailing, 14).frame(height: 44)
                .glassEffect(.regular.interactive(), in: .capsule)
            }
            .accessibilityLabel("Team: \(store.team?.name ?? ""). Switch team")
            Spacer()
            Button { store.tab = .settings } label: {
                Image(systemName: "gearshape").font(.title3).foregroundStyle(.white).frame(width: 44, height: 44)
                    .glassEffect(.regular.interactive(), in: .circle)
            }
            .accessibilityLabel("Settings")
        }
        .padding(.horizontal, 20).padding(.top, 4)
    }
}

// MARK: - Home: one full page per upcoming alarm

struct HomeView: View {
    @Environment(Store.self) private var store

    var body: some View {
        @Bindable var store = store
        let A = store.homeAlarms
        VStack(spacing: 0) {
            TeamBar()
            if A.isEmpty {
                Spacer()
                LiveDial(size: 246)
                if store.canEdit {
                    Button { store.editor = EditorRoute(alarm: nil, date: nil) } label: { Label("Add your first alarm", systemImage: "plus") }
                        .buttonStyle(.lime).padding(.top, 24)
                    Text("You and your editors set the alarms. Everyone else just wakes up.")
                        .font(.footnote).foregroundStyle(Theme.sub).multilineTextAlignment(.center).padding(.top, 12)
                } else {
                    Text("No alarms yet.").font(.title3.weight(.semibold)).padding(.top, 24)
                    Text("When your team sets one, it shows up here.").font(.footnote).foregroundStyle(Theme.sub).padding(.top, 6)
                }
                Spacer()
            } else {
                ScrollView(.horizontal) {
                    LazyHStack(spacing: 0) {
                        ForEach(A) { a in AlarmPage(alarm: a).containerRelativeFrame(.horizontal).id(a.id) }
                    }
                    .scrollTargetLayout()
                }
                .scrollTargetBehavior(.paging)
                .scrollIndicators(.hidden)
                .scrollPosition(id: $store.homePage)
                .sensoryFeedback(.selection, trigger: store.homePage)
                if A.count > 1 { PageDots(alarms: A, selection: $store.homePage).padding(.bottom, 6) }
            }
        }
        .padding(.horizontal, A.isEmpty ? 20 : 0)
        .background(Theme.bg)
    }
}

/// Dots under the pager. Tap jumps; drag across them to scrub fast, with a label (like Instagram).
struct PageDots: View {
    let alarms: [Alarm]
    @Binding var selection: String?
    @State private var scrub: Int?
    @Environment(\.accessibilityReduceMotion) private var rm

    var body: some View {
        let cur = alarms.firstIndex { $0.id == selection } ?? 0
        HStack(spacing: scrub == nil ? 6 : 20) {
            ForEach(alarms.indices, id: \.self) { i in
                Capsule().fill(i == cur ? Theme.lime : .white.opacity(0.25))
                    .frame(width: i == cur ? 20 : 6, height: scrub == nil ? 6 : 8)
            }
        }
        .padding(.horizontal, 16).frame(height: 44)
        .background(scrub == nil ? .clear : .white.opacity(0.08), in: .capsule)
        .overlay(alignment: .top) {
            if let s = scrub {
                VStack(spacing: 2) {
                    Text(alarms[s].title).font(.subheadline.weight(.bold))
                    Text(T.time(alarms[s].hour, alarms[s].minute)).font(.caption).foregroundStyle(Theme.sub)
                }
                .padding(.horizontal, 14).padding(.vertical, 8).glassEffect(.regular, in: .rect(cornerRadius: 14))
                .offset(y: -60).fixedSize()
            }
        }
        .contentShape(.rect)
        .gesture(DragGesture(minimumDistance: 0).onChanged { v in
            let n = CGFloat(alarms.count - 1)
            let span: CGFloat = max(1, n * (scrub == nil ? 12 : 28))
            let f: CGFloat = (v.location.x - 16) / span * n + 0.5
            let i = max(0, min(alarms.count - 1, Int(f)))
            withAnimation(Theme.spring) { scrub = i }
            if alarms[i].id != selection { withAnimation(rm ? nil : Theme.spring) { selection = alarms[i].id } }
        }.onEnded { _ in withAnimation(Theme.spring) { scrub = nil } })
        .animation(Theme.spring, value: cur)
        .accessibilityElement().accessibilityLabel("Alarm \(cur + 1) of \(alarms.count)")
        .accessibilityAdjustableAction { d in
            let n = d == .increment ? min(alarms.count - 1, cur + 1) : max(0, cur - 1)
            selection = alarms[n].id
        }
    }
}

struct AlarmPage: View {
    @Environment(Store.self) private var store
    let alarm: Alarm
    @State private var confirmEnd = false
    @State private var confirmRing = false

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { _ in
            let a = alarm, ri = store.ringInfo(a), now = store.now(), nx = T.date(a.next)
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 8) {
                    AlarmTag(rings: a.rings)
                    Text(ri.active ? "Ringing now" : nx.map { "\(T.dayWord($0, now: now)) · \(T.time(a.hour, a.minute))" } ?? "")
                        .font(.subheadline).foregroundStyle(Theme.sub)
                }
                .padding(.top, 18)
                HStack(alignment: .top) {
                    Text(a.title).font(Theme.display(36)).lineLimit(2).minimumScaleFactor(0.7)
                    Spacer()
                    if store.canEdit {
                        Button { store.editor = EditorRoute(alarm: a, date: nil) } label: {
                            Image(systemName: "pencil").font(.body.weight(.semibold)).foregroundStyle(.white).frame(width: 44, height: 44)
                                .glassEffect(.regular.interactive(), in: .circle)
                        }
                        .accessibilityLabel("Edit \(a.title)")
                    }
                }
                .padding(.top, 8)
                let lit = ri.active ? min(60, Int(now.timeIntervalSince(ri.start ?? now) / 10) + 1) : 0
                Dial(lit: lit, dim: !a.rings, glow: ri.active,
                     chips: ri.active ? chipPlaces(ri.wakes, start: ri.start ?? now, members: store.members) : []) {
                    VStack(spacing: 10) {
                        LED(text: T.hm(a.hour, a.minute), d: 5, g: 2, on: a.rings ? .white : .white.opacity(0.5))
                        Text(ri.active ? "\(ri.upN) OF \(ri.people.count) UP" : nx.map { T.countdown($0, now: now) } ?? "")
                            .font(Theme.kicker).tracking(1).foregroundStyle(Theme.sub).contentTransition(.numericText())
                    }
                }
                .frame(maxWidth: .infinity).padding(.top, 22)
                .accessibilityElement().accessibilityLabel("\(T.time(a.hour, a.minute)). \(ri.active ? "\(ri.upN) of \(ri.people.count) up" : "")")
                Spacer(minLength: 8)
                footer(a, ri).frame(maxWidth: .infinity)
                Spacer(minLength: 8)
            }
            .padding(.horizontal, 20)
        }
        .confirmationDialog("End this alarm for everyone?", isPresented: $confirmEnd, titleVisibility: .visible) {
            Button("End alarm", role: .destructive) { Task { await store.endRing(alarm) } }
        } message: { Text("Phones stop ringing. People still asleep stay asleep.") }
    }

    @ViewBuilder private func footer(_ a: Alarm, _ ri: RingInfo) -> some View {
        if ri.active {
            VStack(spacing: 10) {
                Button(ri.iAmUp || !store.ringsForMe(a) ? "See who’s up" : "Stop alarm") { store.openRing(a.id) }
                    .buttonStyle(.ghost).frame(maxWidth: 240)
                if store.canEdit { Button("End alarm for everyone") { confirmEnd = true }.font(.subheadline.weight(.semibold)).foregroundStyle(Theme.sub) }
            }
        } else if store.canEdit && a.rings {
            Button("Test ring") { confirmRing = true }
                .font(.subheadline.weight(.semibold)).foregroundStyle(Theme.lime)
                .confirmationDialog("Ring the whole team now?", isPresented: $confirmRing, titleVisibility: .visible) {
                    Button("Ring now") { Task { await store.ringNow(a) } }
                } message: { Text("Every phone on the team rings like a real alarm.") }
        } else {
            Text("\(T.daysText(a))\(a.location.isEmpty ? "" : " · \(a.location)")").font(.footnote).foregroundStyle(Theme.sub)
        }
    }
}
