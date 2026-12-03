import WidgetKit
import SwiftUI

@main
struct TeamAlarmWidgets: WidgetBundle {
    var body: some Widget { NextAlarmWidget() }
}

private let lime = Color(red: 0.835, green: 0.973, blue: 0.627)

struct NextAlarmEntry: TimelineEntry {
    let date: Date
    let title: String
    let team: String
    let fire: Date?
}

struct NextAlarmProvider: TimelineProvider {
    /// Written by the app into the App Group after every reschedule.
    private func entry(at now: Date = .now) -> NextAlarmEntry {
        let d = SharedStore.defaults
        let fire = (d.object(forKey: "nextFire") as? Double).map(Date.init(timeIntervalSince1970:)).flatMap { $0 > now ? $0 : nil }
        return NextAlarmEntry(date: now, title: fire == nil ? "No alarm" : d.string(forKey: "nextTitle") ?? "Alarm",
                              team: d.string(forKey: "nextTeam") ?? "Clique Clock", fire: fire)
    }
    func placeholder(in context: Context) -> NextAlarmEntry {
        NextAlarmEntry(date: .now, title: "Morning lift", team: "Westside", fire: .now.addingTimeInterval(3600 * 7))
    }
    func getSnapshot(in context: Context, completion: @escaping (NextAlarmEntry) -> Void) { completion(context.isPreview ? placeholder(in: context) : entry()) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<NextAlarmEntry>) -> Void) {
        let e = entry()
        completion(Timeline(entries: [e], policy: e.fire.map { .after($0.addingTimeInterval(60)) } ?? .never))
    }
}

struct NextAlarmView: View {
    @Environment(\.widgetFamily) private var family
    let entry: NextAlarmEntry
    private var time: String { entry.fire?.formatted(date: .omitted, time: .shortened) ?? "--:--" }

    var body: some View {
        switch family {
        case .accessoryCircular:
            VStack(spacing: 0) {
                Image(systemName: "alarm.fill").font(.caption)
                Text(time.replacingOccurrences(of: " AM", with: "").replacingOccurrences(of: " PM", with: ""))
                    .font(.system(.body, design: .rounded).weight(.semibold))
            }
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 0) {
                Label(entry.title, systemImage: "alarm.fill").font(.caption)
                Text(time).font(.system(.title2, design: .rounded).weight(.semibold))
            }
        default:
            VStack(alignment: .leading, spacing: 2) {
                Image(systemName: "alarm.fill").foregroundStyle(lime)
                Spacer()
                Text(time).font(.system(size: 30, weight: .heavy, design: .rounded)).minimumScaleFactor(0.6)
                Text(entry.title).font(.subheadline.weight(.semibold)).lineLimit(1)
                Text(entry.team).font(.caption).foregroundStyle(.secondary).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

struct NextAlarmWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "NextAlarm", provider: NextAlarmProvider()) { entry in
            NextAlarmView(entry: entry).containerBackground(Color(white: 0.07), for: .widget)
        }
        .configurationDisplayName("Next Alarm")
        .description("The next alarm that rings for you.")
        .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryRectangular])
    }
}
