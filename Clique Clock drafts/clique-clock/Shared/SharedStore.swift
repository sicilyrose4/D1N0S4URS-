import Foundation

/// App Group storage shared by the app and the widget: the next alarm that rings for you.
/// Keys: nextTitle, nextTeam, nextFire (seconds since 1970).
enum SharedStore {
    static let group = "group.edu.ixd415.TeamAlarm"
    static var defaults: UserDefaults { UserDefaults(suiteName: group) ?? .standard }
}
