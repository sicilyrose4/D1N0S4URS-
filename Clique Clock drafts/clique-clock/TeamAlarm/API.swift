import Foundation
import Security

// MARK: - Device identity (no logins: this phone remembers you)

/// A random device UUID + secret, kept in the Keychain so they survive reinstalls of the same build.
enum Identity {
    private static let service = "edu.ixd415.TeamAlarm.identity"

    nonisolated(unsafe) private(set) static var device: String = load("device") ?? store("device", UUID().uuidString.lowercased())
    nonisolated(unsafe) private(set) static var secret: String = load("secret") ?? store("secret", randomHex(24))

    /// Sign out: forget this phone's identity and make a fresh one.
    static func reset() {
        for k in ["device", "secret"] {
            SecItemDelete([kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: k] as CFDictionary)
            UserDefaults.standard.removeObject(forKey: "id." + k)
        }
        device = store("device", UUID().uuidString.lowercased())
        secret = store("secret", randomHex(24))
    }

    private static func randomHex(_ n: Int) -> String {
        var b = [UInt8](repeating: 0, count: n)
        _ = SecRandomCopyBytes(kSecRandomDefault, n, &b)
        return b.map { String(format: "%02x", $0) }.joined()
    }

    private static func load(_ k: String) -> String? {
        var out: CFTypeRef?
        let q: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: k,
                                  kSecReturnData: true, kSecMatchLimit: kSecMatchLimitOne]
        if SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data { return String(data: d, encoding: .utf8) }
        return UserDefaults.standard.string(forKey: "id." + k)   // fallback copy (see store)
    }

    @discardableResult
    private static func store(_ k: String, _ v: String) -> String {
        let q: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: k,
                                  kSecValueData: Data(v.utf8), kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlock]
        // If the Keychain isn't usable (unsigned simulator builds), keep a copy so the phone never loses its identity.
        if SecItemAdd(q as CFDictionary, nil) != errSecSuccess { UserDefaults.standard.set(v, forKey: "id." + k) }
        return v
    }
}

// MARK: - Server

struct ServerError: LocalizedError { let message: String; var errorDescription: String? { message } }

enum API {
    /// POST {url}/rest/v1/rpc/<fn> with {p_device, p_secret, ...args}. Nil values are sent as JSON null.
    static func call(_ fn: String, _ args: [String: Any?] = [:]) async throws -> Data {
        var body: [String: Any] = ["p_device": Identity.device, "p_secret": Identity.secret]
        for (k, v) in args { body[k] = v ?? NSNull() }
        var req = URLRequest(url: Config.url.appending(path: "rest/v1/rpc/\(fn)"))
        req.httpMethod = "POST"
        req.setValue(Config.key, forHTTPHeaderField: "apikey")
        req.setValue("Bearer \(Config.key)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        req.timeoutInterval = 15
        let (data, resp) = try await URLSession.shared.data(for: req)
        if let h = resp as? HTTPURLResponse, !(200..<300).contains(h.statusCode) {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["message"] as? String
            throw ServerError(message: msg ?? String(data: data, encoding: .utf8) ?? "Something went wrong")
        }
        return data
    }

    static func rpc<T: Decodable>(_ fn: String, _ args: [String: Any?] = [:], as: T.Type = T.self) async throws -> T {
        let d = try await call(fn, args)
        return try JSONDecoder().decode(T.self, from: d.isEmpty ? Data("null".utf8) : d)
    }

    /// Ask the server to push this alarm to the team. Fire and forget.
    static func push(team: String, alarm: String, kind: String) {
        var req = URLRequest(url: Config.url.appending(path: "functions/v1/push"))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["device": Identity.device, "secret": Identity.secret,
                                                                    "team": team, "alarm": alarm, "kind": kind])
        Task.detached { _ = try? await URLSession.shared.data(for: req) }
    }
}

// MARK: - Data (cc_team_state and friends)

struct TeamSummary: Codable, Identifiable, Hashable {
    let id: String
    var name: String
    var code: String
    var logo: String?
    var role: String?
    var members: Int?
    var alarms: Int?
    var owner: String?
}

struct Member: Codable, Identifiable, Hashable {
    let id: String          // person key
    var ids: [String]       // their devices
    var first: String
    var last: String
    var role: String
    var fullName: String { "\(first) \(last)".trimmingCharacters(in: .whitespaces) }
    var initials: String { ("\(first.prefix(1))\(last.prefix(1))").uppercased().nonEmpty ?? "?" }
}

struct Wake: Codable, Hashable { let id: String; let at: String; var first: String?; var last: String? }
struct Ring: Codable, Hashable { let id: Int64; let at: String; var ended: String?; var wakes: [Wake] }

struct Alarm: Codable, Identifiable, Hashable {
    let id: String
    var title: String
    var hour: Int
    var minute: Int
    var days: [Int]
    var dates: [String]
    var paused: [String]
    var location: String
    var rings: Bool
    var muted: [String]
    var sound: String
    var tz: String
    var set_by: String?
    var updated_at: String?
    var last: String?
    var next: String?
    var ring: Ring?
}

struct TeamState: Codable {
    struct Me: Codable { var key: String?; var role: String }
    var team: TeamSummary
    var me: Me
    var members: [Member]?
    var alarms: [Alarm]
    var now: String
}

struct HistoryRing: Codable, Hashable { let id: Int64; let alarm_id: String?; let title: String?; let at: String; var ended: String?; var wakes: [Wake] }
struct TeamSound: Codable, Hashable, Identifiable { let id: String; let name: String; var set_by: String? }
struct ImUp: Codable { let ring: Int64; let rank: Int }

// MARK: - Time helpers (ported from app.js)

extension String { var nonEmpty: String? { isEmpty ? nil : self } }

enum T {
    private static let iso: ISO8601DateFormatter = { let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]; return f }()
    private static let isoPlain = ISO8601DateFormatter()
    /// Postgres timestamps ("2026-12-02T14:03:00.123456+00:00"): trim the fraction to milliseconds first.
    static func date(_ s: String?) -> Date? {
        guard var s else { return nil }
        if let dot = s.firstIndex(of: "."), let end = s[dot...].firstIndex(where: { $0 == "+" || $0 == "-" || $0 == "Z" }) {
            let frac = s[s.index(after: dot)..<end]
            s.replaceSubrange(s.index(after: dot)..<end, with: (frac + "000").prefix(3))
        }
        return iso.date(from: s) ?? isoPlain.date(from: s)
    }

    static let DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
    static let LONGDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
    static let MONS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    static let MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

    static func h12(_ h: Int) -> Int { h % 12 == 0 ? 12 : h % 12 }
    static func hm(_ h: Int, _ m: Int) -> String { "\(h12(h)):\(String(format: "%02d", m))" }
    static func time(_ h: Int, _ m: Int) -> String { "\(hm(h, m)) \(h >= 12 ? "PM" : "AM")" }
    static func time(_ d: Date) -> String { let c = Calendar.current.dateComponents([.hour, .minute], from: d); return time(c.hour!, c.minute!) }

    static func ymd(_ d: Date, _ cal: Calendar = .current) -> String {
        let c = cal.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
    }
    static func parseYmd(_ s: String, _ cal: Calendar = .current) -> Date {
        let p = s.split(separator: "-").compactMap { Int($0) }
        return cal.date(from: DateComponents(year: p[0], month: p[1], day: p[2])) ?? .now
    }
    static func addDays(_ s: String, _ n: Int) -> String { ymd(Calendar.current.date(byAdding: .day, value: n, to: parseYmd(s))!) }
    static func weekday(_ s: String) -> Int { Calendar.current.component(.weekday, from: parseYmd(s)) - 1 }   // 0 = Sun
    static func dayName(_ s: String) -> String { let d = parseYmd(s); let c = Calendar.current.dateComponents([.month, .day], from: d); return "\(DAYS[weekday(s)]), \(MONS[c.month! - 1]) \(c.day!)" }
    static func longDay(_ s: String) -> String { let c = Calendar.current.dateComponents([.month, .day], from: parseYmd(s)); return "\(LONGDAYS[weekday(s)]), \(MONTHS[c.month! - 1]) \(c.day!)" }

    static func isPaused(_ a: Alarm, _ day: String) -> Bool { a.paused.contains(day) }
    static func occursOn(_ a: Alarm, _ day: String) -> Bool { !isPaused(a, day) && (a.dates.contains(day) || a.days.contains(weekday(day))) }

    static func daysText(days: [Int], dates: [String]) -> String {
        let d = days.sorted()
        if !d.isEmpty {
            let k = d.map(String.init).joined()
            if k == "0123456" { return "Every day" }
            if k == "12345" { return "Weekdays" }
            if k == "06" { return "Weekends" }
            let mon = d.map { ($0 + 6) % 7 }.sorted()   // Monday first
            if mon.count >= 3, zip(mon, mon.dropFirst()).allSatisfy({ $1 == $0 + 1 }) { return "\(DAYS[(mon.first! + 1) % 7]) to \(DAYS[(mon.last! + 1) % 7])" }
            return mon.map { DAYS[($0 + 1) % 7] }.joined(separator: ", ")
        }
        let ds = dates.sorted().map { s -> String in let c = Calendar.current.dateComponents([.month, .day], from: parseYmd(s)); return "\(MONS[c.month! - 1]) \(c.day!)" }
        return ds.count <= 3 ? ds.joined(separator: ", ") : "\(ds.count) dates"
    }
    static func daysText(_ a: Alarm) -> String { daysText(days: a.days, dates: a.dates) }

    /// "Today", "Tomorrow", "Thursday", "Dec 12"
    static func dayWord(_ d: Date, now: Date) -> String {
        let cal = Calendar.current
        let diff = cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: d)).day ?? 0
        if diff == 0 { return "Today" }
        if diff == 1 { return "Tomorrow" }
        if diff > 1 && diff < 7 { return LONGDAYS[cal.component(.weekday, from: d) - 1] }
        let c = cal.dateComponents([.month, .day], from: d)
        return "\(MONS[c.month! - 1]) \(c.day!)"
    }
    static func countdown(_ d: Date, now: Date) -> String {
        let m = max(0, Int((d.timeIntervalSince(now) / 60).rounded()))
        return m >= 1440 ? "IN \(m / 1440)D \((m % 1440) / 60)H" : "IN \(m / 60)H \(m % 60)M"
    }
}

// MARK: - Names

enum Names {
    // Letters from any language, single spaces, hyphens, apostrophes, periods: "Mary Kate", "Anne-Marie", "José", "O'Neil".
    private static let ok = try! NSRegularExpression(pattern: "^\\p{L}[\\p{L}\\p{M}.]*(?:[ '’-]\\p{L}[\\p{L}\\p{M}.]*)*$")
    static func tidy(_ s: String) -> String { s.precomposedStringWithCanonicalMapping.split(whereSeparator: \.isWhitespace).joined(separator: " ") }
    static func valid(_ s: String) -> Bool { ok.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)) != nil }
    /// (field, message) or nil
    static func error(first f: String, last l: String) -> (String, String)? {
        if f.isEmpty { return ("first", "Add your first name so your team knows who’s up.") }
        if !valid(f) { return ("first", "Use letters, spaces, hyphens, or apostrophes.") }
        if !l.isEmpty && !valid(l) { return ("last", "Use letters, spaces, hyphens, or apostrophes.") }
        return nil
    }
    static func friendly(_ msg: String) -> String { msg.localizedCaseInsensitiveContains("different name") ? "Let’s keep it friendly. Try a different name." : msg }
}
