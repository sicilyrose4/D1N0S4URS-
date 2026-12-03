import Foundation

/// Same values as clique-clock-app/web/config.js. Both are public by design: the publishable key
/// can only call the cc_* functions, and every one of them checks this phone's device secret first.
enum Config {
    static let url = URL(string: "https://uenqfpdztqpjdiiiigij.supabase.co")!
    static let key = "sb_publishable_YzxM3sSNEmFduL0xSfvpMw_VfmEMPzg"
    static let inviteBase = "https://clique-clock.vercel.app/?join="
}
