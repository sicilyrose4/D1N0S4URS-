import SwiftUI
import UserNotifications

@main
struct CliqueApp: App {
    @UIApplicationDelegateAdaptor private var delegate: AppDelegate
    @State private var store = Store.shared

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .preferredColorScheme(.dark)
                .tint(Theme.lime)
                .onOpenURL { store.handle(url: $0) }
        }
    }
}

/// Notifications and push: tapping an alarm (local or push) opens its ringing screen.
final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        Sounds.prepare()
        if Store.shared.registered { application.registerForRemoteNotifications() }
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        let hex = deviceToken.map { String(format: "%02x", $0) }.joined()
        Task { @MainActor in Store.shared.pushToken = hex }
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {}

    /// While the app is open: a ring opens the ringing screen (which plays the sound itself); refresh pushes just reload.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        let info = notification.request.content.userInfo
        guard let alarm = info["alarm"] as? String, let team = info["team"] as? String else { return [.banner, .sound, .list] }
        if info["refresh"] != nil {
            await Store.shared.loadState()
            return []
        }
        PendingRing.set(alarm: alarm, team: team, silent: false)
        return []
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let info = response.notification.request.content.userInfo
        guard let alarm = info["alarm"] as? String, let team = info["team"] as? String else { return }
        if info["refresh"] != nil { await Store.shared.loadState(); return }
        PendingRing.set(alarm: alarm, team: team, silent: false)
    }
}

struct RootView: View {
    @Environment(Store.self) private var store
    @Environment(\.scenePhase) private var phase

    var body: some View {
        @Bindable var store = store
        ZStack {
            BG()
            if !store.registered {
                NavigationStack { WelcomeView() }.transition(.opacity)
            } else if !store.loaded {
                ProgressView().tint(Theme.lime)
            } else if store.teams.isEmpty {
                NavigationStack { StartView() }.transition(.opacity)
            } else {
                MainView().transition(.opacity)
            }
        }
        .animation(Theme.spring, value: store.registered)
        .animation(Theme.spring, value: store.teams.isEmpty)
        .overlay(alignment: .bottom) { ToastView().padding(.bottom, store.registered && !store.teams.isEmpty ? 96 : 24) }
        .fullScreenCover(isPresented: Binding(get: { store.ringing != nil }, set: { if !$0 { store.ringing = nil } })) {
            RingingView().environment(store).overlay(alignment: .bottom) { ToastView().padding(.bottom, 24) }
        }
        .fullScreenCover(isPresented: $store.showCode) { TeamCodeView().environment(store) }
        .task(id: phase) {
            guard phase == .active else { return }
            await store.boot()
            var tick = 1
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(2))
                if Task.isCancelled { break }
                await store.poll(tick: tick)
                tick += 1
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: .openRing)) { _ in store.takePendingRing() }
    }
}

/// Plain toast and the Undo toast, glass, above the tab bar.
struct ToastView: View {
    @Environment(Store.self) private var store
    var body: some View {
        VStack(spacing: 8) {
            if let u = store.undo {
                HStack {
                    Text(u.message).font(.subheadline.weight(.semibold)).lineLimit(2)
                    Spacer()
                    Button("Undo") { store.doUndo() }.font(.subheadline.weight(.bold)).foregroundStyle(Theme.lime)
                }
                .padding(.horizontal, 20).frame(height: 52)
                .glassEffect(.regular, in: .capsule)
                .padding(.horizontal, 20)
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }
            if let t = store.toast {
                Text(t).font(.subheadline.weight(.semibold))
                    .multilineTextAlignment(.center).lineLimit(2).fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 20).padding(.vertical, 12)
                    .glassEffect(.regular, in: .rect(cornerRadius: 24))
                    .padding(.horizontal, 24)   // never wider than the screen; long text wraps to 2 lines
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                    .accessibilityAddTraits(.updatesFrequently)
            }
        }
    }
}

/// Horizontal shake for errors (web .shake).
struct Shake: GeometryEffect {
    var animatableData: CGFloat
    func effectValue(size: CGSize) -> ProjectionTransform {
        ProjectionTransform(CGAffineTransform(translationX: 8 * sin(animatableData * .pi * 4), y: 0))
    }
}
