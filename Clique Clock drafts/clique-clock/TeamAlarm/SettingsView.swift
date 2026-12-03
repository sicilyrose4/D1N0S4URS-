import SwiftUI
import PhotosUI
import UserNotifications
import AlarmKit

enum SettingsPage: Hashable { case name, members, newOwner, logo, privacy }

struct SettingsView: View {
    @Environment(Store.self) private var store
    @Environment(\.scenePhase) private var phase
    @State private var path: [SettingsPage] = []
    @State private var confirmLeave = false
    @State private var confirmDelete = false
    @State private var confirmSignOut = false
    @State private var notif = "…"

    private let ROLE = ["owner": "Owner", "editor": "Editor", "member": "Member"]

    var body: some View {
        NavigationStack(path: $path) {
            List {
                Section("You") {
                    NavigationLink(value: SettingsPage.name) { LabeledContent("Name", value: "\(store.first) \(store.last)".trimmingCharacters(in: .whitespaces)) }
                    Button { Task { await notifTap() } } label: { LabeledContent("Alarms and notifications", value: notif) }.foregroundStyle(.white)
                }
                if let t = store.team {
                    Section(t.name) {
                        NavigationLink(value: SettingsPage.members) { LabeledContent("Members", value: "\(store.members.count)") }
                        LabeledContent("You are", value: ROLE[store.role] ?? "Member")
                        ShareLink(item: store.inviteURL(t), subject: Text("Clique"), message: Text(store.inviteText(t))) {
                            LabeledContent("Invite link") { Text(t.code).font(.body.monospaced().weight(.semibold)).foregroundStyle(Theme.gold) }
                        }
                        .foregroundStyle(.white)
                        if store.role == "owner" {
                            NavigationLink(value: SettingsPage.logo) { LabeledContent("Team logo") { Badge(name: t.name, logo: t.logo, size: 28) } }
                        }
                    }
                    Section {
                        Button("Leave team", role: .destructive) {
                            if store.role == "owner" && store.members.count > 1 { path.append(.newOwner) } else { confirmLeave = true }
                        }
                        if store.role == "owner" { Button("Delete team", role: .destructive) { confirmDelete = true } }
                    } footer: {
                        Text(store.role == "owner" ? "You made this team. To leave, you first hand it to someone." : "Only the owner can delete the team.")
                    }
                }
                Section("Clique") {
                    NavigationLink("Privacy policy", value: SettingsPage.privacy)
                    LabeledContent("Version", value: "2.0 (\(Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? ""))")
                    Button("Sign out", role: .destructive) { confirmSignOut = true }
                }
            }
            .scrollContentBackground(.hidden)
            .background(Theme.bg)
            .navigationTitle("Settings")
            .navigationDestination(for: SettingsPage.self) { p in
                Group {
                    switch p {
                    case .name: NameEditView()
                    case .members: MembersView()
                    case .newOwner: NewOwnerView { path = [] }
                    case .logo: LogoView()
                    case .privacy: PrivacyView()
                    }
                }
                .scrollContentBackground(.hidden).background(Theme.bg)
            }
            .confirmationDialog("Leave \(store.team?.name ?? "")?", isPresented: $confirmLeave, titleVisibility: .visible) {
                Button("Leave team", role: .destructive) { if let t = store.team { store.leaveOrDelete(t, delete: false) } }
            } message: { Text("You can rejoin with the code.") }
            .confirmationDialog("Delete \(store.team?.name ?? "")?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete team", role: .destructive) { if let t = store.team { store.leaveOrDelete(t, delete: true) } }
            } message: { Text("This deletes the team, its alarms and history for everyone.") }
            .confirmationDialog("Sign out on this phone?", isPresented: $confirmSignOut, titleVisibility: .visible) {
                Button("Sign out", role: .destructive) { Task { await store.signOut() } }
            } message: { Text("Your teams stay, but you’ll need to rejoin with codes.") }
        }
        .task(id: phase) { await refreshNotif() }
    }

    private func refreshNotif() async {
        let s = await UNUserNotificationCenter.current().notificationSettings()
        let ak = AlarmManager.shared.authorizationState
        notif = ak == .authorized ? "Alarms on" : s.authorizationStatus == .authorized ? "Notifications only" : s.authorizationStatus == .notDetermined ? "Turn on" : "Off in Settings"
    }

    private func notifTap() async {
        let s = await UNUserNotificationCenter.current().notificationSettings()
        if s.authorizationStatus == .notDetermined || AlarmManager.shared.authorizationState == .notDetermined { await store.requestPermissions() }
        else if let u = URL(string: UIApplication.openSettingsURLString) { await UIApplication.shared.open(u) }
        await refreshNotif()
    }
}

struct NameEditView: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var first = ""
    @State private var last = ""
    @State private var bad: String?
    @State private var error = ""
    @State private var shakes: CGFloat = 0

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                NameFields(first: $first, last: $last, bad: bad, error: error, shakes: shakes, onSubmit: save)
                Text("Use the same name on every phone so your team sees you once.").font(.footnote).foregroundStyle(Theme.sub)
                Button("Save", action: save).buttonStyle(.lime).padding(.top, 12)
            }
            .padding(20)
        }
        .navigationTitle("Name")
        .onAppear { first = store.first; last = store.last }
    }

    private func save() {
        Task {
            let e = await saveName(store, first: first, last: last)
            bad = e?.0; error = e?.1 ?? ""
            if e != nil { withAnimation(.linear(duration: 0.4)) { shakes += 1 } } else { dismiss(); store.show("Name saved") }
        }
    }
}

struct MembersView: View {
    @Environment(Store.self) private var store
    @State private var picked: Member?
    @State private var ownerConfirm: Member?
    private let ROLE = ["owner": "Owner", "editor": "Editor", "member": "Member"]

    var body: some View {
        let owner = store.role == "owner"
        List {
            Section {
                ForEach(["owner", "editor", "member"].flatMap { r in store.members.filter { $0.role == r } }) { m in
                    Button { if owner && !store.isMe(m) { picked = m } } label: {
                        HStack(spacing: 12) {
                            Avatar(text: m.initials, size: 34, bg: Theme.lime, fg: Theme.limeInk)
                            Text(m.fullName).font(.body.weight(.semibold))
                            if store.isMe(m) { Text("You").font(.caption).foregroundStyle(Theme.muted) }
                            Spacer()
                            Text(ROLE[m.role] ?? "").foregroundStyle(Theme.sub)
                            if owner && !store.isMe(m) { Image(systemName: "chevron.right").font(.footnote.weight(.bold)).foregroundStyle(Theme.muted) }
                        }
                        .foregroundStyle(.white)
                    }
                    .disabled(!owner || store.isMe(m))
                }
            } footer: {
                Text(owner ? "Tap someone to make them an editor. Editors can set and change alarms." : "The owner and editors set the alarms.")
            }
            if let t = store.team {
                Section {
                    ShareLink(item: store.inviteURL(t), subject: Text("Clique"), message: Text(store.inviteText(t))) { Label("Invite people", systemImage: "person.badge.plus") }
                }
            }
        }
        .navigationTitle("Members")
        .confirmationDialog(picked?.fullName ?? "", isPresented: Binding(get: { picked != nil }, set: { if !$0 { picked = nil } }), titleVisibility: .visible, presenting: picked) { m in
            if m.role == "editor" { Button("Remove editor") { set(m, "member") } } else { Button("Make editor") { set(m, "editor") } }
            Button("Make owner") { ownerConfirm = m }
        } message: { m in Text(m.role == "editor" ? "Editors can set and change alarms." : "Make them an editor so they can set and change alarms.") }
        .confirmationDialog("Make \(ownerConfirm?.first ?? "") the owner?", isPresented: Binding(get: { ownerConfirm != nil }, set: { if !$0 { ownerConfirm = nil } }), titleVisibility: .visible, presenting: ownerConfirm) { m in
            Button("Make owner") { set(m, "owner") }
        } message: { _ in Text("You’ll become an editor. Only the owner can delete the team or pick editors.") }
    }

    private func set(_ m: Member, _ role: String) {
        Task {
            do {
                _ = try await API.call("cc_set_role", ["p_team": store.teamID, "p_person": m.id, "p_role": role])
                try? await store.loadTeams(); await store.loadState()
                store.show(role == "owner" ? "\(m.first) owns the team now" : role == "editor" ? "\(m.first) is an editor" : "\(m.first) is a member")
            } catch { store.show(error.localizedDescription) }
        }
    }
}

struct NewOwnerView: View {
    @Environment(Store.self) private var store
    let onLeft: () -> Void
    @State private var pick: Member?
    @State private var confirm = false

    var body: some View {
        List {
            Section {
                ForEach(store.members.filter { !store.isMe($0) }) { m in
                    Button { pick = m; Haptic.tap() } label: {
                        HStack(spacing: 12) {
                            Avatar(text: m.initials, size: 40, bg: Theme.lime, fg: Theme.limeInk)
                            VStack(alignment: .leading) { Text(m.fullName).font(.body.weight(.semibold)); Text(m.role.capitalized).font(.caption).foregroundStyle(Theme.sub) }
                            Spacer()
                            Image(systemName: pick?.id == m.id ? "largecircle.fill.circle" : "circle").foregroundStyle(pick?.id == m.id ? Theme.lime : Theme.muted)
                        }
                        .foregroundStyle(.white)
                    }
                }
            } header: {
                Text("You made \(store.team?.name ?? "this team"), so someone has to own it before you go. They’ll set alarms and pick editors.").textCase(nil)
            }
            Section { Button("Make owner and leave") { confirm = true }.buttonStyle(.lime).disabled(pick == nil).listRowBackground(Color.clear).listRowInsets(.init()) }
        }
        .navigationTitle("Pick a new owner")
        .confirmationDialog("Leave \(store.team?.name ?? "")?", isPresented: $confirm, titleVisibility: .visible) {
            Button("Leave team", role: .destructive) {
                guard let m = pick, let t = store.team else { return }
                Task {
                    do { _ = try await API.call("cc_set_role", ["p_team": t.id, "p_person": m.id, "p_role": "owner"]) } catch { return store.show(error.localizedDescription) }
                    onLeft()
                    store.leaveOrDelete(t, delete: false)
                }
            }
        } message: { Text("\(pick?.fullName ?? "") becomes the owner. You can rejoin with the code.") }
    }
}

struct LogoView: View {
    @Environment(Store.self) private var store
    @State private var item: PhotosPickerItem?
    @State private var image: UIImage?

    var body: some View {
        let t = store.team
        VStack(spacing: 14) {
            Badge(name: t?.name ?? "", logo: t?.logo, size: 120).shadow(color: .black.opacity(0.4), radius: 20, y: 12).padding(.top, 30)
            Text("Shows next to \(t?.name ?? "your team") on everyone’s phone.").font(.footnote).foregroundStyle(Theme.sub)
            Spacer()
            PhotosPicker(selection: $item, matching: .images) { Text(t?.logo == nil ? "Choose a photo" : "Choose a new photo") }.buttonStyle(.lime)
            if t?.logo != nil { Button("Remove logo") { upload("") }.buttonStyle(.ghost) }
        }
        .padding(20)
        .navigationTitle("Team logo")
        .onChange(of: item) { _, it in loadPicked(it) { image = $0 }; item = nil }
        .fullScreenCover(isPresented: Binding(get: { image != nil }, set: { if !$0 { image = nil } })) {
            if let image { LogoCropView(image: image) { upload($0) } }
        }
    }

    private func upload(_ logo: String) {
        Task {
            do { _ = try await API.call("cc_set_logo", ["p_team": store.teamID, "p_logo": logo]) } catch { return store.show(error.localizedDescription) }
            try? await store.loadTeams(); await store.loadState()
            store.show(logo.isEmpty ? "Logo removed" : "Logo updated")
        }
    }
}

struct PrivacyView: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text("Clique is a student prototype for a class project. It keeps as little as it can.")
                Text("What we store").font(.headline).padding(.top, 8)
                Text("The name you type, the teams you join, your team’s alarms and sounds, and when you stopped each alarm. If you allow notifications, a token so we can send them.")
                Text("Who sees it").font(.headline).padding(.top, 8)
                Text("Only people on the same team see your name and when you woke up. No ads, no trackers, nothing sold.")
                Text("Deleting it").font(.headline).padding(.top, 8)
                Text("Leave a team to remove yourself. The owner can delete a team, which removes everything about it.")
            }
            .foregroundStyle(Theme.sub).padding(20)
        }
        .navigationTitle("Privacy")
    }
}
