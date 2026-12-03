import SwiftUI
import UIKit

// Style C "Scoreboard": dark, lime, gold, LED dot digits, glass. Tokens match web/styles.css.
enum Theme {
    static let bg = Color(red: 0x12 / 255, green: 0x12 / 255, blue: 0x12 / 255)
    static let lime = Color(red: 0xd5 / 255, green: 0xf8 / 255, blue: 0xa0 / 255)
    static let limeInk = Color(red: 0x1d / 255, green: 0x2a / 255, blue: 0x0c / 255)
    static let gold = Color(red: 0xe6 / 255, green: 0xd1 / 255, blue: 0x99 / 255)
    static let goldInk = Color(red: 0x2a / 255, green: 0x1f / 255, blue: 0x0a / 255)
    static let red = Color(red: 1, green: 0x7a / 255, blue: 0x6b / 255)
    static let sub = Color(white: 0xa3 / 255)
    static let muted = Color(white: 0x8f / 255)
    static let line = Color.white.opacity(0.09)
    /// Solid control fills (web --surface / --surface-2) so the scanlines never show through fields, rows and buttons.
    static let surface = Color(white: 0x1e / 255)
    static let surface2 = Color(white: 0x23 / 255)
    /// Grain strength (web --noise-op): Nathan's pick, riso specks under soft light at 25%.
    static let noise = 0.25

    /// Display type: Fustat, the same font as the web (bundled variable font, Fonts/Fustat.ttf, OFL). Scales with Dynamic Type.
    static func fustat(_ size: CGFloat, _ w: Font.Weight = .heavy) -> Font { .custom("Fustat-Regular", size: size).weight(w) }
    static func display(_ size: CGFloat, _ w: Font.Weight = .heavy) -> Font { fustat(size, w) }
    static let kicker = fustat(12, .bold)
    /// Apple's sheet/push spring
    static let spring = Animation.spring(response: 0.42, dampingFraction: 0.86)
    static let pop = Animation.spring(response: 0.35, dampingFraction: 0.6)
}

enum Haptic {
    static func tap() { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
    static func heavy() { UIImpactFeedbackGenerator(style: .heavy).impactOccurred() }
    static func success() { UINotificationFeedbackGenerator().notificationOccurred(.success) }
    static func error() { UINotificationFeedbackGenerator().notificationOccurred(.error) }
}

// MARK: - LED dot digits (5x7, the web FONT)

struct LED: View {
    static let font: [Character: String] = [
        "0": "01110100011001110101110011000101110", "1": "00100011000010000100001000010001110", "2": "01110100010000100010001000100011111",
        "3": "11111000100010000010000011000101110", "4": "00010001100101010010111110001000010", "5": "11111100001111000001000011000101110",
        "6": "00110010001000011110100011000101110", "7": "11111000010001000100010000100001000", "8": "01110100011000101110100011000101110",
        "9": "01110100011000101111000010001001100", "A": "01110100011000111111100011000110001", "P": "11110100011000111110100001000010000",
        "M": "10001110111010110101100011000110001", " ": "00000000000000000000000000000000000",
    ]
    let text: String
    var d: CGFloat = 6
    var g: CGFloat = 2
    var on: Color = .white
    var off: Color = .white.opacity(0.07)

    private func cols(_ c: Character) -> Int { c == ":" ? 1 : 5 }
    private var size: CGSize {
        let w = text.reduce(0) { $0 + CGFloat(cols($1)) * d + CGFloat(cols($1) - 1) * g } + CGFloat(max(0, text.count - 1)) * (d + g)
        return CGSize(width: w, height: 7 * d + 6 * g)
    }

    var body: some View {
        Canvas { ctx, _ in
            var x: CGFloat = 0
            for ch in text {
                let n = cols(ch), bits = Array(ch == ":" ? "0010100" : LED.font[ch] ?? LED.font[" "]!)
                for (i, b) in bits.enumerated() {
                    let r = CGRect(x: x + CGFloat(i % n) * (d + g), y: CGFloat(i / n) * (d + g), width: d, height: d)
                    ctx.fill(Path(ellipseIn: r), with: .color(b == "1" ? on : off))
                }
                x += CGFloat(n) * d + CGFloat(n - 1) * g + d + g
            }
        }
        .frame(width: size.width, height: size.height)
        .accessibilityHidden(true)
    }
}

// MARK: - Dial: 60 bulbs around a glass face

struct Dial<Center: View>: View {
    var size: CGFloat = 300
    var radius: CGFloat = 140
    var lit: Int = 0
    var dim = false            // info-only alarms
    var glow = false           // ringing
    var face: Color? = nil     // a flat face instead of glass (the green screen)
    var chips: [(id: String, text: String, deg: Double)] = []
    var chipStyle: (bg: Color, fg: Color) = (Theme.lime, Theme.limeInk)
    @ViewBuilder var center: Center

    var body: some View {
        ZStack {
            ForEach(0..<60, id: \.self) { i in
                let a = Double(i) * 6 * .pi / 180
                Circle()
                    .fill(i < lit ? Color.white : Color.white.opacity(0.09))
                    .shadow(color: i < lit ? .white.opacity(0.35) : .clear, radius: 2)
                    .frame(width: 6, height: 6)
                    .opacity(dim && i % 2 == 0 ? 0.2 : 1)
                    .offset(x: radius * sin(a), y: -radius * cos(a))
            }
            .animation(.easeOut(duration: 0.25), value: lit)
            Group {
                if let face { Circle().fill(face) } else { Circle().fill(.clear).glassEffect(.regular, in: .circle) }
            }
                .padding(size * 0.1333)
                .shadow(color: glow ? Theme.lime.opacity(0.18) : .clear, radius: 20)
                .overlay(Circle().strokeBorder(glow ? Theme.lime.opacity(0.25) : .clear, lineWidth: 1).padding(size * 0.1333))
            center
            ForEach(chips, id: \.id) { c in
                let a = c.deg * .pi / 180
                Avatar(text: c.text, size: 28, bg: chipStyle.bg, fg: chipStyle.fg)
                    .overlay(Circle().stroke(Theme.bg, lineWidth: 3))
                    .offset(x: radius * sin(a), y: -radius * cos(a))
                    .transition(.scale(scale: 0.4).combined(with: .opacity))
            }
            .animation(Theme.pop, value: chips.map(\.id))
        }
        .frame(width: size, height: size)
    }
}

/// Wake chips sit on the ring where each person woke, in order, never overlapping (13° apart).
func chipPlaces(_ wakes: [Wake], start: Date, members: [Member]) -> [(id: String, text: String, deg: Double)] {
    var out: [(id: String, text: String, deg: Double)] = []
    for w in wakes {
        var deg = min(354, max(0, ((T.date(w.at) ?? start).timeIntervalSince(start) / 600) * 360))
        if let p = out.last, deg < p.deg + 13 { deg = p.deg + 13 }
        let m = members.first { $0.id == w.id }
        out.append((w.id, m?.initials ?? "?", deg))
    }
    return out
}

// MARK: - Small pieces

struct Avatar: View {
    let text: String
    var size: CGFloat = 36
    var bg: Color = Theme.surface2
    var fg: Color = Theme.sub
    var body: some View {
        Text(text).font(Theme.fustat(size * 0.36, .bold))
            .foregroundStyle(fg)
            .frame(width: size, height: size).background(bg, in: .circle)
    }
}

/// Team logo (a JPEG data URL) or the team's initials on gold.
struct Badge: View {
    let name: String
    let logo: String?
    var size: CGFloat = 36
    var body: some View {
        let r = size * 0.32
        Group {
            if let logo, logo.hasPrefix("data:image/jpeg;base64,"),
               let d = Data(base64Encoded: String(logo.dropFirst("data:image/jpeg;base64,".count))), let img = UIImage(data: d) {
                Image(uiImage: img).resizable().scaledToFill()
            } else {
                Text(name.split(separator: " ").prefix(2).compactMap(\.first).map(String.init).joined().uppercased())
                    .font(Theme.fustat(size * 0.38, .heavy))
                    .foregroundStyle(Theme.goldInk)
                    .frame(maxWidth: .infinity, maxHeight: .infinity).background(Theme.gold)
            }
        }
        .frame(width: size, height: size).clipShape(.rect(cornerRadius: r))
        .accessibilityHidden(true)
    }
}

/// Rings / Reminder
struct AlarmTag: View {
    let rings: Bool
    var paused = false
    var body: some View {
        let (text, icon, fg): (String, String?, Color) = paused ? ("Paused", nil, Theme.sub) : rings ? ("Rings", "bell.fill", Theme.lime) : ("Reminder", "bell.slash", Theme.sub)
        HStack(spacing: 4) {
            if let icon { Image(systemName: icon).font(.system(size: 10, weight: .bold)) }
            Text(text)
        }
        .font(.system(size: 12, weight: .semibold))
        .foregroundStyle(fg)
        .padding(.horizontal, 9).frame(height: 24)
        .background(rings && !paused ? Theme.lime.opacity(0.12) : .clear, in: .capsule)
        .overlay(Capsule().strokeBorder(rings && !paused ? .clear : .white.opacity(0.18), lineWidth: 1))
    }
}

/// Six code cells (join and team code screens)
struct CodeCells: View {
    let code: String
    var color: Color = .white
    var cursor = false
    var body: some View {
        HStack(spacing: 8) {
            ForEach(0..<6, id: \.self) { i in
                let ch = i < code.count ? String(Array(code)[i]) : ""
                Text(ch)
                    .font(Theme.display(32))
                    .foregroundStyle(color)
                    .frame(maxWidth: .infinity).frame(height: 74)
                    .background(Theme.surface, in: .rect(cornerRadius: 16))
                    .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(cursor && i == code.count ? Theme.lime : .clear, lineWidth: 2))
                    .contentTransition(.numericText())
                    .animation(Theme.pop, value: ch)
            }
        }
        .accessibilityElement().accessibilityLabel("Code \(code.map(String.init).joined(separator: " "))")
    }
}

// MARK: - Buttons

/// Big pill button. Spring press scale like the web's .btn:active.
struct PillStyle: ButtonStyle {
    enum Kind { case lime, gold, ghost }
    var kind: Kind = .lime
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(Theme.display(17, .bold))
            .frame(maxWidth: .infinity).padding(16)
            .foregroundStyle(kind == .lime ? Theme.limeInk : kind == .gold ? Theme.goldInk : .white)
            .background(kind == .lime ? Theme.lime : kind == .gold ? Theme.gold : Theme.bg, in: .capsule)
            .overlay(Capsule().strokeBorder(kind == .ghost ? .white.opacity(0.3) : .clear, lineWidth: 1.5))
            .opacity(enabled ? 1 : 0.35)
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
            .animation(configuration.isPressed ? .easeOut(duration: 0.08) : Theme.spring, value: configuration.isPressed)
    }
}

struct PressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
            .animation(configuration.isPressed ? .easeOut(duration: 0.08) : Theme.spring, value: configuration.isPressed)
    }
}

extension ButtonStyle where Self == PillStyle {
    static var lime: PillStyle { PillStyle(kind: .lime) }
    static var gold: PillStyle { PillStyle(kind: .gold) }
    static var ghost: PillStyle { PillStyle(kind: .ghost) }
}
extension ButtonStyle where Self == PressStyle { static var press: PressStyle { PressStyle() } }

/// The welcome screen's sunrise (web .tf.sunrise)
struct Sunrise: View {
    var body: some View {
        ZStack {
            LinearGradient(stops: [.init(color: Color(red: 0.106, green: 0.102, blue: 0.09), location: 0),
                                   .init(color: Color(red: 0.165, green: 0.157, blue: 0.141), location: 0.55),
                                   .init(color: Color(red: 0.56, green: 0.69, blue: 0.37), location: 1)], startPoint: .top, endPoint: .bottom)
            EllipticalGradient(stops: [.init(color: Theme.lime, location: 0), .init(color: Theme.lime.opacity(0.55), location: 0.35),
                                       .init(color: .clear, location: 0.7)], center: UnitPoint(x: 0.5, y: 1.1), startRadiusFraction: 0, endRadiusFraction: 0.75)
        }
        .noisy()
    }
}

/// Editor and onboarding header panel (web .tf): warm dark gradient with grain.
struct HeaderFill: View {
    var body: some View {
        LinearGradient(colors: [Color(red: 0.165, green: 0.157, blue: 0.141), Color(red: 0.2, green: 0.19, blue: 0.17)], startPoint: .top, endPoint: .bottom)
            .noisy()
    }
}

/// Grain tile (Assets "Grain", @3x so one speck = one device pixel, made by tools/make_assets.py), static, like the web's .noisy::after.
extension View {
    func noisy() -> some View {
        overlay { Image("Grain").resizable(resizingMode: .tile).interpolation(.none).blendMode(.softLight).opacity(Theme.noise).allowsHitTesting(false).accessibilityHidden(true) }
    }
}

/// 1 pt white 2.2% line every 6 pt, drawn once; sits behind every screen (web .screen scanlines).
struct Scanlines: View {
    var body: some View {
        Canvas { ctx, size in
            var y: CGFloat = 0
            while y < size.height { ctx.fill(Path(CGRect(x: 0, y: y, width: size.width, height: 1)), with: .color(.white.opacity(0.022))); y += 6 }
        }
        .drawingGroup()
        .allowsHitTesting(false).accessibilityHidden(true)
    }
}

/// Root screen background: Theme.bg with the full-screen grain, plus scanlines, edge to edge.
struct BG: View {
    var body: some View { ZStack { Theme.bg.noisy(); Scanlines() }.ignoresSafeArea() }
}

/// Live clock pieces: "6:30" and "WED DEC 2"
func liveTime(_ d: Date) -> (t: String, date: String) {
    let c = Calendar.current.dateComponents([.hour, .minute, .month, .day, .weekday], from: d)
    return (T.hm(c.hour!, c.minute!), "\(T.DAYS[c.weekday! - 1].uppercased()) \(T.MONS[c.month! - 1].uppercased()) \(c.day!)")
}
