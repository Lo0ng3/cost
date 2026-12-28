import ExpoModulesCore
import UIKit

// 底部原生 UISegmentedControl 图标导航栏（支持 iOS 26 液态玻璃胶囊与滑块）
public final class NativeTabBarView: ExpoView {
  private let segmentedControl = UISegmentedControl()
  private var icons: [String] = []
  private var selectedIcons: [String] = []
  private var currentIndex: Int = 0
  private var isDarkMode: Bool = false
  private var activeColorHex: String = "#0B0D12"
  private var inactiveColorHex: String = "#8E96A4"
  private var isUpdatingProgrammatically = false

  let onValueChange = EventDispatcher()

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    backgroundColor = .clear
    clipsToBounds = false

    segmentedControl.apportionsSegmentWidthsByContent = false
    segmentedControl.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    segmentedControl.addTarget(self, action: #selector(handleValueChanged(_:)), for: .valueChanged)
    addSubview(segmentedControl)
    applySelectionTint()
  }

  private func applySelectionTint() {
    segmentedControl.overrideUserInterfaceStyle = isDarkMode ? .dark : .light
    segmentedControl.selectedSegmentTintColor = isDarkMode
      ? UIColor(white: 1.0, alpha: 0.16)
      : UIColor(white: 0.0, alpha: 0.07)
  }

  public override func layoutSubviews() {
    super.layoutSubviews()
    segmentedControl.frame = bounds
  }

  public func setIcons(_ value: [String]) {
    if value == icons { return }
    let countChanged = value.count != icons.count
    icons = value
    if countChanged { rebuildSegments() } else { refreshSegmentImages() }
  }

  public func setSelectedIcons(_ value: [String]) {
    if value == selectedIcons { return }
    selectedIcons = value
    refreshSegmentImages()
  }

  public func setSelectedIndex(_ index: Int) {
    currentIndex = index
    guard index >= 0 && index < segmentedControl.numberOfSegments else { return }
    if segmentedControl.selectedSegmentIndex != index {
      isUpdatingProgrammatically = true
      segmentedControl.selectedSegmentIndex = index
      isUpdatingProgrammatically = false
    }
    refreshSegmentImages()
  }

  public func setIsDark(_ isDark: Bool) {
    if isDarkMode == isDark && segmentedControl.overrideUserInterfaceStyle != .unspecified { return }
    isDarkMode = isDark
    applySelectionTint()
    refreshSegmentImages()
  }

  public func setActiveColor(_ hex: String) {
    if activeColorHex == hex { return }
    activeColorHex = hex
    refreshSegmentImages()
  }

  public func setInactiveColor(_ hex: String) {
    if inactiveColorHex == hex { return }
    inactiveColorHex = hex
    refreshSegmentImages()
  }

  private func rebuildSegments() {
    isUpdatingProgrammatically = true
    segmentedControl.removeAllSegments()
    for idx in 0..<icons.count {
      segmentedControl.insertSegment(with: renderIcon(at: idx, selected: idx == currentIndex), at: idx, animated: false)
    }
    if currentIndex >= 0 && currentIndex < icons.count {
      segmentedControl.selectedSegmentIndex = currentIndex
    } else if !icons.isEmpty {
      currentIndex = 0
      segmentedControl.selectedSegmentIndex = 0
    }
    isUpdatingProgrammatically = false
  }

  private func refreshSegmentImages() {
    let count = min(icons.count, segmentedControl.numberOfSegments)
    for idx in 0..<count {
      segmentedControl.setImage(renderIcon(at: idx, selected: idx == currentIndex), forSegmentAt: idx)
    }
  }

  private func renderIcon(at index: Int, selected: Bool) -> UIImage {
    let symbolName = (selected && index < selectedIcons.count && !selectedIcons[index].isEmpty)
      ? selectedIcons[index]
      : (index < icons.count ? icons[index] : "circle")
    let fallback = selected
      ? (isDarkMode ? UIColor.white : UIColor(white: 0.08, alpha: 1))
      : (isDarkMode ? UIColor(white: 0.62, alpha: 1) : UIColor(white: 0.52, alpha: 1))
    let color = parseHex(selected ? activeColorHex : inactiveColorHex) ?? fallback
    let cfg = UIImage.SymbolConfiguration(pointSize: 20, weight: selected ? .semibold : .regular)
    return (UIImage(systemName: symbolName, withConfiguration: cfg) ?? UIImage())
      .withTintColor(color, renderingMode: .alwaysOriginal)
  }

  private func parseHex(_ raw: String) -> UIColor? {
    var s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    if s.hasPrefix("#") { s.removeFirst() }
    guard s.count == 6, let n = UInt64(s, radix: 16) else { return nil }
    return UIColor(
      red: CGFloat((n >> 16) & 0xFF) / 255.0,
      green: CGFloat((n >> 8) & 0xFF) / 255.0,
      blue: CGFloat(n & 0xFF) / 255.0,
      alpha: 1.0
    )
  }

  @objc private func handleValueChanged(_ sender: UISegmentedControl) {
    if isUpdatingProgrammatically { return }
    let idx = sender.selectedSegmentIndex
    guard idx >= 0 else { return }
    currentIndex = idx
    refreshSegmentImages()
    onValueChange(["index": idx])
  }
}
