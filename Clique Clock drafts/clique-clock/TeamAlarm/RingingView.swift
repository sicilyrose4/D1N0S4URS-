import SwiftUI

/// Full-screen ringing layer for one alarm (web openRinging): rattling dial, slide to stop → cc_im_up,
/// who's up, then the green "Everyone's up" moment and back home.
struct RingingView: View {
    @Environment(Store.self) private var store
    @Environment(\.accessibilityReduceMotion) private var rm
    @State private var phase: Phase = .ring
    @State private var started = false
    @State private var open = false
    @State private var thumbX: CGFloat = 0
    @State private var dragging = false
    @State private var sliding = false
    @State private var allUp = false
    @State private var greenR: CGFloat = 0
    @State private var dialCenter: CGPoint = .zero
    @State private var pull: CGFloat = 0
    @State private var t0 = Date()

    enum Phase { case ring, after }

    var body: some View {
        if let a = store.alarm(store.ringing) {
            let ri = store.ringInfo(a)
            content(a, ri)
                .onAppear { start(a, ri) }
                .onChange(of: ri.active) { _, active in if !active && phase == .ring { store.closeRing() } }   // ended by an editor, or timed out
                .onChange(of: ri.upN) { old, n in
                    if n > old { Haptic.tap() }
                    if ri.people.count > 0 && n >= ri.people.count && phase == .after && !allUp { goGreen() }
                }
        } else {
            Theme.bg.ignoresSafeArea().onAppear { store.ringing = nil }
        }
    }

    private func start(_ a: Alarm, _ ri: RingInfo) {
        guard !started else { return }
        started = true
        phase = ri.active && store.ringsForMe(a) && !ri.iAmUp ? .ring : .after
        open = phase == .after
        if phase == .ring && !store.ringSilent { SoundPlayer.shared.ring(a.sound, team: store.teamID) }
        if phase == .after && ri.people.count > 0 && ri.upN >= ri.people.count { goGreen() }
        // a big haptic swing every 3 s while ringing
        Task {
            while phase == .ring && store.ringing == a.id {
                try? await Task.sleep(for: .seconds(3))
                if phase == .ring && !dragging { Haptic.heavy(); try? await Task.sleep(for: .milliseconds(90)); Haptic.heavy() }
            }
        }
    }

    private func content(_ a: Alarm, _ ri: RingInfo) -> some View {
        let ink: Color = allUp ? Theme.limeInk : .white
        return ZStack {
            Theme.bg.ignoresSafeArea()
            Circle().fill(Theme.lime).frame(width: greenR * 2, height: greenR * 2).position(dialCenter).ignoresSafeArea()
            VStack(spacing: 0) {
                HStack {
                    Spacer()
                    Button { store.closeRing() } label: {
                        Image(systemName: "xmark").font(.body.weight(.bold)).foregroundStyle(ink).frame(width: 44, height: 44)
                            .glassEffect(.regular.interactive(), in: .circle)
                    }
                    .accessibilityLabel("Close")
                }
                Text(a.title).font(Theme.display(38)).foregroundStyle(ink).multilineTextAlignment(.center)
                    .lineLimit(3).minimumScaleFactor(0.6).padding(.horizontal, 30)
                TimelineView(.animation(minimumInterval: 1 / 60, paused: rm && phase == .after)) { ctx in
                    let t = ctx.date.timeIntervalSince(t0)
                    dial(a, ri, t: t, ink: ink)
                }
                .padding(.top, 40)
                .onGeometryChange(for: CGPoint.self) { p in let f = p.frame(in: .named("rscr")); return CGPoint(x: f.midX, y: f.midY) } action: { dialCenter = $0 }
                if !allUp {
                    Text("\(Text("\(ri.upN)").foregroundStyle(.white).fontWeight(.semibold)) of \(ri.people.count) up")
                        .font(.body).foregroundStyle(Theme.sub).contentTransition(.numericText()).padding(.top, 36)
                        .animation(Theme.spring, value: ri.upN)
                }
                who(ri, ink: ink).padding(.top, 14)
                Spacer(minLength: 0)
                if phase == .ring {
                    TimelineView(.animation(minimumInterval: 1 / 60, paused: rm)) { ctx in
                        slider(t: ctx.date.timeIntervalSince(t0), a: a)
                    }
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                }
            }
            .padding(.horizontal, 20).padding(.bottom, 12)
        }
        .coordinateSpace(.named("rscr"))
        .offset(y: pull)
        .gesture(DragGesture().onChanged { v in
            guard phase == .after else { return }
            pull = v.translation.height > 0 ? v.translation.height : v.translation.height / 4
        }.onEnded { v in
            guard phase == .after else { return }
            if v.predictedEndTranslation.height > 180 { store.closeRing() } else { withAnimation(Theme.spring) { pull = 0 } }
        })
        .sensoryFeedback(.success, trigger: allUp)
    }

    // MARK: dial + sound waves + rattle

    private func dial(_ a: Alarm, _ ri: RingInfo, t: Double, ink: Color) -> some View {
        let ringing = phase == .ring && !dragging
        let b = t.truncatingRemainder(dividingBy: 3) - 1   // a big swing at second 1 of every 3
        let e = b >= 0 && b < 1 ? exp(-b * 4.5) : 0
        let amp: Double = ringing && !allUp && !rm ? 1 : 0
        let tau = 2 * Double.pi
        let dx = amp * (0.6 * sin(t * tau * 23) + 2 * e * sin(b * tau * 11 + 1))
        let rot = amp * (0.5 * sin(t * tau * 17) + 6 * e * sin(b * tau * 11))
        let lit = allUp ? 60 : ri.active ? min(60, Int(store.now().timeIntervalSince(ri.start ?? store.now()) / 10) + 1) : 60
        return ZStack {
            Waves(t: t, ringing: phase == .ring, frozen: allUp, green: allUp, reduce: rm).frame(width: 390, height: 390)
            Dial(size: 270, radius: 125, lit: lit, glow: !allUp, face: allUp ? .white.opacity(0.3) : nil,
                 chips: chipPlaces(ri.wakes, start: ri.start ?? store.now(), members: store.members),
                 chipStyle: allUp ? (Theme.limeInk, Theme.lime) : (Theme.lime, Theme.limeInk)) {
                if allUp {
                    VStack(spacing: 6) {
                        Image(systemName: "checkmark").font(.system(size: 30, weight: .bold))
                        Text("Everyone’s up").font(Theme.display(17))
                    }
                    .foregroundStyle(Theme.limeInk).transition(.scale(scale: 0.6).combined(with: .opacity))
                } else {
                    VStack(spacing: 10) {
                        LED(text: T.hm(a.hour, a.minute), d: 5, g: 2)
                        Text(phase == .ring ? "RINGING" : "YOU’RE UP").font(Theme.kicker).tracking(1).foregroundStyle(Theme.sub)
                    }
                }
            }
        }
        .frame(width: 270, height: 270)
        .offset(x: dx).rotationEffect(.degrees(rot))
        .scaleEffect(rm && ringing ? 1 + 0.02 * max(0, sin(max(0, b) / 0.9 * .pi)) : 1)
        .accessibilityElement().accessibilityLabel(allUp ? "Everyone’s up" : "\(a.title), \(T.time(a.hour, a.minute)), \(phase == .ring ? "ringing" : "you’re up")")
    }

    // MARK: who's up

    private func who(_ ri: RingInfo, ink: Color) -> some View {
        let wakeAt = Dictionary(ri.wakes.map { ($0.id, T.date($0.at) ?? .now) }, uniquingKeysWith: min)
        let up = ri.people.filter { wakeAt[$0.id] != nil }.sorted { wakeAt[$0.id]! < wakeAt[$1.id]! }
        let asleep = ri.people.filter { wakeAt[$0.id] == nil }
        return VStack(spacing: 0) {
            if !allUp {
                Button { withAnimation(Theme.spring) { open.toggle() }; Haptic.tap() } label: {
                    HStack(spacing: 6) {
                        Text("\(ri.upN) of \(ri.people.count) up").font(.subheadline.weight(.semibold))
                        Image(systemName: "chevron.down").font(.caption.weight(.bold)).rotationEffect(.degrees(open ? 180 : 0))
                    }
                    .foregroundStyle(Theme.sub).frame(height: 36).padding(.horizontal, 14)
                }
                .accessibilityValue(open ? "Expanded" : "Collapsed")
            }
            if open && !allUp {
                ScrollView {
                    VStack(spacing: 0) {
                        ForEach(Array(up.enumerated()), id: \.element.id) { i, m in
                            row(rank: "\(i + 1)", m: m, up: true, note: store.isMe(m) ? "You" : i == 0 ? "First up" : nil,
                                time: T.time(wakeAt[m.id]!), first: i == 0)
                        }
                        ForEach(asleep) { m in row(rank: "", m: m, up: false, note: store.isMe(m) ? "You" : "Still asleep", time: "", first: false) }
                    }
                }
                .frame(maxHeight: 220)
                .transition(.opacity.combined(with: .move(edge: .top)))
            }
        }
    }

    private func row(rank: String, m: Member, up: Bool, note: String?, time: String, first: Bool) -> some View {
        HStack(spacing: 12) {
            Text(rank).font(.footnote.weight(.bold)).foregroundStyle(Theme.muted).frame(width: 18)
            Avatar(text: m.initials, size: 34, bg: up ? Theme.lime : .white.opacity(0.08), fg: up ? Theme.limeInk : Theme.sub)
            VStack(alignment: .leading, spacing: 1) {
                Text(m.fullName).font(.body.weight(.semibold)).foregroundStyle(up ? .white : Theme.sub)
                if let note { Text(note).font(.caption).foregroundStyle(Theme.muted) }
            }
            Spacer()
            Text(time).font(.subheadline.monospacedDigit()).foregroundStyle(first ? Theme.lime : Theme.sub)
        }
        .padding(.vertical, 8)
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }

    // MARK: slide to stop

    private func slider(t: Double, a: Alarm) -> some View {
        GeometryReader { g in
            let maxX = g.size.width - 72
            let b = t.truncatingRemainder(dividingBy: 3) - 1, e = b >= 0 && b < 1 ? exp(-b * 4.5) : 0
            let amp: Double = dragging || sliding || rm ? 0 : 1
            let shake = amp * (0.5 * sin(t * 2 * .pi * 21) + 5 * e * sin(b * 2 * .pi * 11 + 0.5))
            ZStack(alignment: .leading) {
                Capsule().fill(.clear).glassEffect(.regular, in: .capsule)
                Capsule().fill(Theme.lime.opacity(0.18)).frame(width: max(0, thumbX) + 60, height: 60).padding(.leading, 6)
                Text("Slide to stop").font(Theme.display(17, .bold)).frame(maxWidth: .infinity).padding(.leading, 52)
                    .opacity(max(0, 1 - thumbX / (maxX * 0.45)))
                Circle().fill(Theme.lime).frame(width: 60, height: 60)
                    .overlay(Image(systemName: sliding ? "checkmark" : "arrow.right").font(.title3.weight(.bold)).foregroundStyle(Theme.limeInk)
                        .contentTransition(.symbolEffect(.replace)))
                    .scaleEffect(dragging ? 1.06 : 1)
                    .offset(x: 6 + thumbX)
                    .gesture(DragGesture(minimumDistance: 0).onChanged { v in
                        guard !sliding else { return }
                        if !dragging { dragging = true; SoundPlayer.shared.stop() }
                        var nx = v.translation.width
                        if nx < 0 { nx /= 3 }
                        if nx > maxX { nx = maxX + (nx - maxX) / 4 }
                        if (nx > maxX * 0.92) != (thumbX > maxX * 0.92) { Haptic.tap() }
                        thumbX = nx
                    }.onEnded { v in
                        dragging = false
                        if thumbX > maxX * 0.92 || (v.predictedEndTranslation.width > maxX && thumbX > maxX * 0.5) {
                            sliding = true
                            withAnimation(Theme.spring) { thumbX = maxX }
                            Haptic.success()
                            stop(a)
                        } else {
                            withAnimation(.spring(response: 0.35, dampingFraction: 0.8)) { thumbX = 0 }
                            if !store.ringSilent { SoundPlayer.shared.ring(a.sound, team: store.teamID) }
                        }
                    })
            }
            .frame(height: 72)
            .offset(x: shake)
        }
        .frame(height: 72)
        .accessibilityElement().accessibilityLabel("Slide to stop")
        .accessibilityAddTraits(.isButton)
        .accessibilityAction { sliding = true; stop(a) }
    }

    private func stop(_ a: Alarm) {
        SoundPlayer.shared.stop()
        Task {
            do {
                try await store.imUp()
                withAnimation(Theme.spring) { phase = .after; open = true }
                guard let fresh = store.alarm(a.id) else { return }   // `a` is the copy from before cc_im_up
                let ri = store.ringInfo(fresh)
                if ri.people.count > 0 && ri.upN >= ri.people.count { try? await Task.sleep(for: .milliseconds(450)); goGreen() }
            } catch {
                store.show(error.localizedDescription)
                sliding = false
                withAnimation(Theme.spring) { thumbX = 0 }
                if !store.ringSilent { SoundPlayer.shared.ring(a.sound, team: store.teamID) }
            }
        }
    }

    /// Green fills the circle, a breath, then blooms to the edges. Then home, on its own.
    private func goGreen() {
        guard !allUp else { return }
        Haptic.success()
        if rm {
            greenR = 1100; allUp = true
        } else {
            withAnimation(.timingCurve(0.3, 0.7, 0.3, 1, duration: 0.39)) { greenR = 99 }
            Task {
                try? await Task.sleep(for: .milliseconds(380))
                withAnimation(Theme.pop) { allUp = true }
                try? await Task.sleep(for: .milliseconds(160))
                withAnimation(.timingCurve(0.6, 0, 0.2, 1, duration: 0.75)) { greenR = 1100 }
            }
        }
        Task {
            try? await Task.sleep(for: .seconds(4.2))
            if allUp && pull == 0 && store.ringing != nil { store.closeRing() }
        }
    }
}

/// The radial sound bars around the dial (web drawWaves): a burst of notes each second, bigger every third.
struct Waves: View {
    let t: Double
    let ringing: Bool
    let frozen: Bool
    let green: Bool
    let reduce: Bool

    var body: some View {
        Canvas { ctx, size in
            let c = CGPoint(x: size.width / 2, y: size.height / 2)
            var env = 0.0
            if !frozen {
                let beat = floor(t)
                for k in stride(from: beat - 2, through: beat, by: 1) where k >= 0 {
                    let big = ringing && Int(k) % 3 == 1
                    for o in big ? [0, 0.14, 0.28, 0.42, 0.6, 0.74] : [0, 0.18, 0.36, 0.54] where t >= k + o { env += exp(-(t - k - o) * 5) }
                }
            }
            env = min(1.1, env) * (ringing ? 1 : 0.45)
            for i in 0..<120 {
                let deg = Double(i * 3), u = deg <= 180 ? deg / 180 : (360 - deg) / 180
                let v = reduce || frozen ? 0.3 : env * (0.35 + 0.65 * (1 - u)) * (0.6 + 0.4 * sin(u * 17 + t * 5)) * (0.75 + 0.25 * sin(deg * .pi * 2 / 120 - t * 2))
                let a = deg * .pi / 180, r1 = 145.0, r2 = 149 + v * 36
                var p = Path()
                p.move(to: CGPoint(x: c.x + r1 * sin(a), y: c.y - r1 * cos(a)))
                p.addLine(to: CGPoint(x: c.x + r2 * sin(a), y: c.y - r2 * cos(a)))
                let alpha = green ? 0.15 + 0.4 * min(1, v) : 0.2 + 0.6 * min(1, v)
                ctx.stroke(p, with: .color(green ? Theme.limeInk.opacity(alpha) : .white.opacity(alpha)), style: StrokeStyle(lineWidth: 2, lineCap: .round))
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}
