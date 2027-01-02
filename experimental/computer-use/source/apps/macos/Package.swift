// swift-tools-version: 6.0
// The helper's Swift by itself, for its tests (`tests/swift`), which `scripts/check --all` runs on a Mac. The app that is shipped is
// built by `scripts/build-app`.
import PackageDescription

let package = Package(
    name: "ComputerUse",
    platforms: [.macOS(.v13)],
    targets: [
        .target(name: "ComputerUse", path: "swift", exclude: ["Main.swift"]),
        .testTarget(name: "ComputerUseTests", dependencies: ["ComputerUse"], path: "tests/swift"),
    ]
)
