import AppKit
import Foundation

// @forge:component
// id: forge_monitor_login_host
// name: Forge monitor login host
// description: Dedicated macOS app owns explicit project-folder consent and supervises the CLI.
// container: container:workbench_cli
// responsibilities:
// - Retain a user-selected project bookmark and run the public maintenance CLI after login.
// @forge:end
// @forge:code
// id: host_forge_monitor_login
// name: Host Forge monitor at login
// description: Resolve the authorized project folder, retain access for child CLI lifetime,
//   and report blocked access without changing system privacy databases or broad permissions.
// component: component:forge_monitor_login_host
// @forge:end

struct Configuration: Decodable {
    let project: String
    let directory: String
    let environment: [String: String]
}

final class Monitor: NSObject, NSApplicationDelegate {
    private var child: Process?
    private var scope: URL?
    private var quitting = false
    private var config: Configuration!
    private var directory: URL!
    private var timer: Timer?

    private func status(_ state: String, _ detail: String = "", pid: Int32? = nil) {
        var value: [String: Any] = ["state": state, "detail": detail,
            "at": ISO8601DateFormatter().string(from: Date())]
        if let pid = pid { value["pid"] = pid }
        guard let data = try? JSONSerialization.data(withJSONObject: value, options: [.sortedKeys]),
              let directory = directory else { return }
        let path = directory.appendingPathComponent("launcher-status.json")
        try? data.write(to: path, options: [.atomic])
        try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: path.path)
    }

    private func projectURL() throws -> URL {
        let data = try Data(contentsOf: directory.appendingPathComponent("project.bookmark"))
        var stale = false
        let url = try URL(resolvingBookmarkData: data, options: [.withSecurityScope],
                          relativeTo: nil, bookmarkDataIsStale: &stale)
        guard url.standardizedFileURL.path == URL(fileURLWithPath: config.project).standardizedFileURL.path else {
            throw NSError(domain: "ForgeMonitor", code: 1,
                userInfo: [NSLocalizedDescriptionKey: "Project moved; reauthorize the configured checkout."])
        }
        _ = url.startAccessingSecurityScopedResource()
        scope = url
        _ = try Data(contentsOf: url.appendingPathComponent(".forge/settings.json"))
        if stale { try saveBookmark(url) }
        return url
    }

    private func saveBookmark(_ url: URL) throws {
        let data = try url.bookmarkData(options: [.withSecurityScope],
                                       includingResourceValuesForKeys: nil, relativeTo: nil)
        let path = directory.appendingPathComponent("project.bookmark")
        try data.write(to: path, options: [.atomic])
        try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: path.path)
    }

    private func authorize() {
        NSApp.setActivationPolicy(.regular)
        NSApp.activate(ignoringOtherApps: true)
        let panel = NSOpenPanel()
        panel.title = "Allow Forge Monitor to access Forge"
        panel.message = "Select the Forge checkout below to allow its maintenance service to run after login."
        panel.prompt = "Allow Forge Folder"
        panel.canChooseFiles = false
        panel.canChooseDirectories = true
        panel.allowsMultipleSelection = false
        panel.directoryURL = URL(fileURLWithPath: config.project)
        guard panel.runModal() == .OK, let selected = panel.url,
              selected.standardizedFileURL.path == URL(fileURLWithPath: config.project).standardizedFileURL.path else {
            status("authorization_cancelled", "The configured Forge folder was not selected.")
            NSApp.terminate(nil)
            return
        }
        do {
            try saveBookmark(selected)
            let project = try projectURL()
            try probe(project)
            status("authorized", "Project bookmark and actual CLI access verified.")
        } catch { status("blocked", error.localizedDescription) }
        NSApp.terminate(nil)
    }

    private func probe(_ project: URL) throws {
        let process = Process()
        process.executableURL = project.appendingPathComponent("packages/cli/.venv/bin/forge")
        process.arguments = ["--project", project.path, "maintenance", "status", "--json"]
        process.currentDirectoryURL = project
        process.environment = config.environment
        let log = directory.appendingPathComponent("access-probe.log")
        FileManager.default.createFile(atPath: log.path, contents: nil, attributes: [.posixPermissions: 0o600])
        let handle = try FileHandle(forWritingTo: log)
        defer { try? handle.close() }
        process.standardOutput = handle
        process.standardError = handle
        try process.run()
        process.waitUntilExit()
        if process.terminationStatus != 0 {
            throw NSError(domain: "ForgeMonitor", code: 2,
                userInfo: [NSLocalizedDescriptionKey: "The selected folder could not run the actual Forge CLI; inspect access-probe.log."])
        }
    }

    private func start(_ project: URL) {
        guard !quitting else { return }
        do {
            let process = Process()
            process.executableURL = project.appendingPathComponent("packages/cli/.venv/bin/forge")
            process.arguments = ["--project", project.path, "maintenance", "run"]
            process.currentDirectoryURL = project
            process.environment = config.environment
            for (name, output) in [("monitor.stdout.log", true), ("monitor.stderr.log", false)] {
                let path = directory.appendingPathComponent(name)
                FileManager.default.createFile(atPath: path.path, contents: nil, attributes: [.posixPermissions: 0o600])
                let handle = try FileHandle(forWritingTo: path)
                try handle.seekToEnd()
                if output { process.standardOutput = handle } else { process.standardError = handle }
            }
            process.terminationHandler = { [weak self] finished in
                DispatchQueue.main.async {
                    guard let self = self, !self.quitting else { return }
                    self.status("restarting", "CLI exited with status \(finished.terminationStatus); restart in 60 seconds.")
                    self.timer = Timer.scheduledTimer(withTimeInterval: 60, repeats: false) { [weak self] _ in self?.start(project) }
                }
            }
            try process.run()
            child = process
            status("running", "Supervising the public Forge maintenance command.", pid: process.processIdentifier)
        } catch {
            status("blocked", error.localizedDescription)
            NSApp.terminate(nil)
        }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        do {
            guard let url = Bundle.main.url(forResource: "configuration", withExtension: "json") else {
                throw NSError(domain: "ForgeMonitor", code: 3, userInfo: [NSLocalizedDescriptionKey: "Missing configuration."])
            }
            config = try JSONDecoder().decode(Configuration.self, from: Data(contentsOf: url))
            directory = URL(fileURLWithPath: config.directory)
            if CommandLine.arguments.contains("--authorize") ||
                (!CommandLine.arguments.contains("--run") && !CommandLine.arguments.contains("--probe") &&
                 !FileManager.default.fileExists(atPath: directory.appendingPathComponent("project.bookmark").path)) {
                status("authorization_prompt", "Select the configured Forge checkout in the folder panel.")
                authorize(); return
            }
            let project = try projectURL()
            if CommandLine.arguments.contains("--probe") {
                try probe(project)
                status("access_verified", "Access survives a fresh launcher process.")
                NSApp.terminate(nil)
            } else { start(project) }
        } catch {
            status("blocked", error.localizedDescription)
            NSApp.terminate(nil)
        }
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        quitting = true
        timer?.invalidate()
        if let child = child, child.isRunning { child.terminate() }
        scope?.stopAccessingSecurityScopedResource()
        return .terminateNow
    }
}

let application = NSApplication.shared
application.setActivationPolicy(.accessory)
let delegate = Monitor()
application.delegate = delegate
application.run()
