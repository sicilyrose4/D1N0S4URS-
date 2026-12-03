import SwiftUI
import PhotosUI

// MARK: - Welcome

struct WelcomeView: View {
    var body: some View {
        VStack(spacing: 0) {
            VStack(alignment: .leading, spacing: 0) {
                Text("CLIQUE").font(Theme.display(18)).tracking(2.5).padding(.top, 14)
                Spacer()
                TimelineView(.everyMinute) { ctx in
                    LED(text: liveTime(ctx.date).t, d: 12, g: 3, off: .black.opacity(0.22))
                }
                Text("Wake up\ntogether.").font(Theme.display(40)).padding(.top, 10)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 24).padding(.bottom, 28)
            .background(Sunrise().clipShape(.rect(cornerRadius: 36)).ignoresSafeArea(edges: .top))

            VStack(spacing: 14) {
                NavigationLink("Get started") { NameView() }.buttonStyle(.lime)
                Text("No password. This phone remembers you.").font(.footnote).foregroundStyle(Theme.sub)
            }
            .padding(20).padding(.top, 6)
        }
        .background(Theme.bg)
        .toolbarVisibility(.hidden, for: .navigationBar)
    }
}

// MARK: - Name (onboarding and Settings)

struct NameFields: View {
    @Binding var first: String
    @Binding var last: String
    var bad: String?
    var error: String
    var shakes: CGFloat
    var onSubmit: () -> Void
    @FocusState private var focus: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            field("First name", required: true, text: $first, key: "first", content: .givenName)
            field("Last name", required: false, text: $last, key: "last", content: .familyName)
            Text(error).font(.footnote.weight(.medium)).foregroundStyle(Theme.red).frame(minHeight: 18)
                .accessibilityAddTraits(.isStaticText)
        }
        .onAppear { if first.isEmpty { focus = "first" } }
    }

    private func field(_ label: String, required: Bool, text: Binding<String>, key: String, content: UITextContentType) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 6) {
                Text(label).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.sub)
                if required { Text("*").foregroundStyle(Theme.lime) } else { Text("Optional").font(.caption).foregroundStyle(Theme.muted) }
            }
            TextField("", text: text, prompt: Text(key == "first" ? "Mary Kate" : "").foregroundStyle(Theme.muted))
                .font(.title3.weight(.semibold))
                .textContentType(content).textInputAutocapitalization(.words).autocorrectionDisabled()
                .submitLabel(key == "first" ? .next : .done)
                .focused($focus, equals: key)
                .onSubmit { if key == "first" { focus = "last" } else { onSubmit() } }
                .padding(.horizontal, 16).frame(height: 54)
                .background(.white.opacity(0.06), in: .rect(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(bad == key ? Theme.red : focus == key ? Theme.lime.opacity(0.6) : .clear, lineWidth: 1.5))
                .modifier(Shake(animatableData: bad == key ? shakes : 0))
                .onChange(of: text.wrappedValue) { _, v in if v.count > 30 { text.wrappedValue = String(v.prefix(30)) } }
        }
    }
}

/// Validates, then cc_register. Returns (field, message) on failure; the server's word filter error is shown kindly.
@MainActor
func saveName(_ store: Store, first: String, last: String) async -> (String, String)? {
    let f = Names.tidy(first), l = Names.tidy(last)
    if let e = Names.error(first: f, last: l) { Haptic.error(); return e }
    do { try await store.register(first: f, last: l); return nil }
    catch { Haptic.error(); return ("first", Names.friendly(error.localizedDescription)) }
}

struct NameView: View {
    @Environment(Store.self) private var store
    @State private var first = ""
    @State private var last = ""
    @State private var bad: String?
    @State private var error = ""
    @State private var shakes: CGFloat = 0
    @State private var busy = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("What should your team call you?").font(Theme.display(34)).padding(.top, 8)
            Text("This is how you show up when the alarm rings.").font(.body).foregroundStyle(Theme.sub).padding(.top, 8)
            NameFields(first: $first, last: $last, bad: bad, error: error, shakes: shakes, onSubmit: submit).padding(.top, 30)
            Spacer()
            Button(busy ? "Saving" : "Continue", action: submit).buttonStyle(.lime).disabled(busy)
        }
        .padding(20)
        .background(Theme.bg)
    }

    private func submit() {
        guard !busy else { return }
        busy = true
        Task {
            let e = await saveName(store, first: first, last: last)
            bad = e?.0; error = e?.1 ?? ""
            if e != nil { withAnimation(.linear(duration: 0.4)) { shakes += 1 } }
            busy = false
        }
    }
}

// MARK: - Home with no team: live clock + two big actions

struct LiveDial: View {
    var size: CGFloat = 300
    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { ctx in
            let lt = liveTime(ctx.date), s = Calendar.current.component(.second, from: ctx.date)
            Dial(size: size, radius: size * 0.4667, lit: s + 1) {
                VStack(spacing: 10) {
                    LED(text: lt.t, d: size > 280 ? 6 : 5, g: 2)
                    Text(lt.date).font(Theme.kicker).tracking(1).foregroundStyle(Theme.sub)
                }
            }
        }
        .accessibilityElement().accessibilityLabel(Text(Date.now, style: .time))
    }
}

struct StartView: View {
    @Environment(Store.self) private var store
    var body: some View {
        VStack(spacing: 0) {
            HStack { Text("Hi, \(store.first)".uppercased()).font(Theme.kicker).tracking(1).foregroundStyle(Theme.sub); Spacer() }
            Spacer()
            LiveDial()
            Spacer()
            bigRow("Join a team", lime: true) { JoinView(initial: "") }
            bigRow("Create a team", lime: false) { CreateView() }
        }
        .padding(20)
        .background(Theme.bg)
        .toolbarVisibility(.hidden, for: .navigationBar)
    }

    private func bigRow<D: View>(_ title: String, lime: Bool, @ViewBuilder dest: @escaping () -> D) -> some View {
        NavigationLink { dest() } label: {
            HStack { Text(title).font(Theme.display(24)); Spacer(); Image(systemName: "arrow.right").font(.title2.weight(.bold)) }
                .foregroundStyle(lime ? Theme.lime : .white)
                .padding(.vertical, 20).padding(.horizontal, 2)
                .overlay(alignment: .top) { Rectangle().fill(Theme.line).frame(height: 1) }
                .contentShape(.rect)
        }
        .buttonStyle(.press)
    }
}

// MARK: - Join

struct JoinView: View {
    @Environment(Store.self) private var store
    var initial: String
    @State private var code = ""
    @State private var preview: TeamSummary?
    @State private var error = ""
    @State private var shakes: CGFloat = 0
    @State private var joining = false
    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Team code").font(Theme.display(44))
            Text("Ask your team’s owner for the code, or tap their invite link.").foregroundStyle(Theme.sub).padding(.top, 8)
            ZStack {
                TextField("", text: $code)
                    .textInputAutocapitalization(.characters).autocorrectionDisabled().keyboardType(.asciiCapable)
                    .focused($focused).opacity(0.02).accessibilityLabel("Team code")
                CodeCells(code: code, cursor: focused).allowsHitTesting(false)
            }
            .contentShape(.rect).onTapGesture { focused = true }
            .modifier(Shake(animatableData: shakes))
            .padding(.top, 28)
            Text(error).font(.footnote.weight(.medium)).foregroundStyle(Theme.red).padding(.top, 12)
            if let p = preview {
                Button { join() } label: {
                    HStack(spacing: 14) {
                        Badge(name: p.name, logo: p.logo, size: 48)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(p.name).font(Theme.display(19)).lineLimit(1)
                            Text("\(p.owner.map { "Owner \($0) · " } ?? "")\(p.members ?? 0) \(p.members == 1 ? "person" : "people")")
                                .font(.footnote).foregroundStyle(Theme.sub)
                        }
                        Spacer()
                        Text(joining ? "Joining" : "Join").font(Theme.display(15, .bold)).foregroundStyle(Theme.limeInk)
                            .padding(.horizontal, 18).frame(height: 40).background(Theme.lime, in: .capsule)
                    }
                    .padding(16).glassEffect(.regular.interactive(), in: .rect(cornerRadius: 22))
                }
                .buttonStyle(.press).disabled(joining)
                .accessibilityLabel("Join \(p.name)")
                .transition(.scale(scale: 0.94).combined(with: .opacity))
            }
            Spacer()
        }
        .padding(20)
        .background(Theme.bg)
        .animation(Theme.spring, value: preview)
        .onAppear { code = initial; if initial.isEmpty { focused = true } else { lookup(initial) } }
        .onChange(of: code) { _, v in
            let c = String(v.uppercased().filter { $0.isLetter || $0.isNumber }.prefix(6))
            if c != v { code = c; return }
            error = ""; preview = nil
            if c.count == 6 { focused = false; lookup(c) }
        }
    }

    private func lookup(_ asked: String) {
        Task {
            do {
                let p = try await API.rpc("cc_preview_team", ["p_code": asked], as: TeamSummary?.self)
                guard asked == code else { return }   // they kept typing
                if let p { preview = p; Haptic.tap() } else { fail("No team with that code.") }
            } catch { if asked == code { fail(error.localizedDescription) } }
        }
    }
    private func fail(_ m: String) { error = m; withAnimation(.linear(duration: 0.4)) { shakes += 1 }; Haptic.error() }
    private func join() {
        joining = true
        Task { do { try await store.join(code: code) } catch { fail(error.localizedDescription) }; joining = false }
    }
}

// MARK: - Create

struct CreateView: View {
    @Environment(Store.self) private var store
    @State private var name = ""
    @State private var logo: String?
    @State private var error = ""
    @State private var shakes: CGFloat = 0
    @State private var busy = false
    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Name your team").font(Theme.display(44))
            Text("You’ll be the owner. You can make others editors later.").foregroundStyle(Theme.sub).padding(.top, 8)
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 6) { Text("Team name").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.sub); Text("*").foregroundStyle(Theme.lime) }
                TextField("", text: $name, prompt: Text("Westside Baseball").foregroundStyle(Theme.muted))
                    .font(.title2.weight(.bold)).textInputAutocapitalization(.words).submitLabel(.done)
                    .focused($focused).onSubmit(create)
                    .padding(.horizontal, 16).frame(height: 58)
                    .background(.white.opacity(0.06), in: .rect(cornerRadius: 14))
                    .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(error.isEmpty ? .clear : Theme.red, lineWidth: 1.5))
                    .modifier(Shake(animatableData: shakes))
                    .onChange(of: name) { _, v in if v.count > 40 { name = String(v.prefix(40)) } }
            }
            .padding(.top, 26)
            LogoPickerRow(logo: $logo, name: name).padding(.top, 18)
            Text(error).font(.footnote.weight(.medium)).foregroundStyle(Theme.red).padding(.top, 12)
            Spacer()
            Button(busy ? "Creating" : "Create team", action: create).buttonStyle(.lime).disabled(busy)
        }
        .padding(20)
        .background(Theme.bg)
        .onAppear { focused = true }
    }

    private func create() {
        let n = Names.tidy(name)
        guard !n.isEmpty else { error = "Give your team a name."; withAnimation(.linear(duration: 0.4)) { shakes += 1 }; Haptic.error(); return }
        busy = true
        Task {
            do { try await store.createTeam(name: n, logo: logo) }
            catch {
                self.error = Names.friendly(error.localizedDescription).replacingOccurrences(of: "name.", with: "team name.")
                withAnimation(.linear(duration: 0.4)) { shakes += 1 }; Haptic.error()
            }
            busy = false
        }
    }
}

/// "Logo  Optional ........ Add >" row: pick a photo, then move and scale it in a square.
struct LogoPickerRow: View {
    @Binding var logo: String?
    var name: String
    @State private var item: PhotosPickerItem?
    @State private var image: UIImage?

    var body: some View {
        PhotosPicker(selection: $item, matching: .images) {
            HStack {
                Text("Logo").font(.body.weight(.semibold))
                Text("Optional").font(.caption).foregroundStyle(Theme.muted)
                Spacer()
                if let logo { Badge(name: name, logo: logo, size: 30); Text("Change").foregroundStyle(Theme.sub) } else { Text("Add").foregroundStyle(Theme.sub) }
                Image(systemName: "chevron.right").font(.footnote.weight(.bold)).foregroundStyle(Theme.muted)
            }
            .padding(.horizontal, 16).frame(height: 54)
            .background(.white.opacity(0.06), in: .rect(cornerRadius: 14))
        }
        .buttonStyle(.press)
        .onChange(of: item) { _, it in loadPicked(it) { image = $0 }; item = nil }
        .fullScreenCover(isPresented: Binding(get: { image != nil }, set: { if !$0 { image = nil } })) {
            if let image { LogoCropView(image: image) { logo = $0 } }
        }
    }
}

func loadPicked(_ it: PhotosPickerItem?, _ done: @escaping (UIImage) -> Void) {
    guard let it else { return }
    Task { if let d = try? await it.loadTransferable(type: Data.self), let img = UIImage(data: d) { await MainActor.run { done(img) } } }
}

/// Move and Scale: drag to move, pinch or slide to zoom (up to 12x), then a 256 px JPEG data URL ≤ 110 KB.
struct LogoCropView: View {
    let image: UIImage
    let onDone: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var z: CGFloat = 1
    @State private var off: CGSize = .zero
    @GestureState private var drag: CGSize = .zero
    @GestureState private var pinch: CGFloat = 1
    private let F: CGFloat = 300

    private var base: CGFloat { F / min(image.size.width, image.size.height) }
    private func size(_ zz: CGFloat) -> CGSize { CGSize(width: image.size.width * base * zz, height: image.size.height * base * zz) }
    private func clamp(_ o: CGSize, _ zz: CGFloat) -> CGSize {
        let s = size(zz), mx = (s.width - F) / 2, my = (s.height - F) / 2
        return CGSize(width: max(-mx, min(mx, o.width)), height: max(-my, min(my, o.height)))
    }

    var body: some View {
        let zz = max(1, min(12, z * pinch)), s = size(zz)
        VStack(spacing: 0) {
            HStack {
                Button("Cancel") { dismiss() }
                Spacer()
                Text("Move and Scale").font(.headline)
                Spacer()
                Button("Choose") { onDone(render()); Haptic.tap(); dismiss() }.fontWeight(.bold).foregroundStyle(Theme.lime)
            }
            .padding(20)
            Spacer()
            Image(uiImage: image).resizable()
                .frame(width: s.width, height: s.height)
                .offset(x: off.width + drag.width, y: off.height + drag.height)
                .frame(width: F, height: F).clipShape(.rect(cornerRadius: 40))
                .overlay(RoundedRectangle(cornerRadius: 40).strokeBorder(.white.opacity(0.4), lineWidth: 1))
                .contentShape(.rect)
                .gesture(DragGesture().updating($drag) { v, st, _ in st = v.translation }
                    .onEnded { v in withAnimation(Theme.spring) { off = clamp(CGSize(width: off.width + v.translation.width, height: off.height + v.translation.height), z) } })
                .simultaneousGesture(MagnifyGesture().updating($pinch) { v, st, _ in st = v.magnification }
                    .onEnded { v in let nz = max(1, min(12, z * v.magnification)); withAnimation(Theme.spring) { off = clamp(CGSize(width: off.width * nz / z, height: off.height * nz / z), nz); z = nz } })
                .onTapGesture(count: 2) { withAnimation(Theme.spring) { z = 1; off = .zero } }
            Spacer()
            HStack(spacing: 12) {
                Image(systemName: "square").font(.caption)
                Slider(value: Binding(get: { z }, set: { nz in off = clamp(CGSize(width: off.width * nz / z, height: off.height * nz / z), nz); z = nz }), in: 1...12)
                    .accessibilityLabel("Zoom")
                Image(systemName: "square").font(.title3)
            }
            .foregroundStyle(Theme.sub).padding(.horizontal, 30)
            Text("Drag to move. Pinch or slide to zoom.").font(.footnote).foregroundStyle(Theme.sub).padding(.vertical, 16)
        }
        .background(Color.black)
    }

    private func render() -> String {
        let out: CGFloat = 256, k = out / F, s = size(z)
        let fmt = UIGraphicsImageRendererFormat(); fmt.scale = 1
        let img = UIGraphicsImageRenderer(size: CGSize(width: out, height: out), format: fmt).image { ctx in
            UIColor(Theme.bg).setFill(); ctx.fill(CGRect(x: 0, y: 0, width: out, height: out))
            image.draw(in: CGRect(x: (F / 2 + off.width - s.width / 2) * k, y: (F / 2 + off.height - s.height / 2) * k, width: s.width * k, height: s.height * k))
        }
        var q: CGFloat = 0.86
        var b64 = img.jpegData(compressionQuality: q)?.base64EncodedString() ?? ""
        while b64.count > 110_000 - 23 && q > 0.4 { q -= 0.1; b64 = img.jpegData(compressionQuality: q)?.base64EncodedString() ?? "" }
        return "data:image/jpeg;base64," + b64
    }
}

// MARK: - Team code (after creating)

struct TeamCodeView: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var shown = ""

    var body: some View {
        let t = store.team
        VStack(alignment: .leading, spacing: 14) {
            Text("\(t?.name ?? "")\nis ready.").font(Theme.display(44)).padding(.top, 36)
            Text("Team code").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.sub).padding(.top, 12)
            CodeCells(code: shown, color: Theme.gold)
            Text("Anyone with this code can join. Share the invite link and they join with one tap, no typing.")
                .font(.footnote).foregroundStyle(Theme.sub)
            Spacer()
            if let t {
                ShareLink(item: store.inviteURL(t), subject: Text("Clique"), message: Text(store.inviteText(t))) { Text("Share invite") }
                    .buttonStyle(.gold)
            }
            Button("Done") { dismiss() }.buttonStyle(.ghost)
        }
        .padding(20)
        .background(Theme.bg)
        .task {
            // the code cascades in, one cell at a time
            for ch in t?.code ?? "" { try? await Task.sleep(for: .milliseconds(60)); shown.append(ch) }
        }
    }
}
