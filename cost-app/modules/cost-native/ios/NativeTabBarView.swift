import ExpoModulesCore
import UIKit

// 底部原生 UISegmentedControl 液态玻璃图文导航栏（用于 Xcode 26 + iOS 26 真·液态玻璃交互透镜）：
// - 图标 + 中文标题上下居中排版；
// - 选中态纯黑/纯白高对比 + 柔和半透浅灰同心胶囊；未选中态中性灰图标 + 清晰深色文字。
public final class NativeTabBarView: ExpoView {
  private let segmentedControl = UISegmentedControl()
  private var titles: [String] = []
  private var icons: [String] = []
  private var selectedIcons: [String] = []
  private var currentIndex: Int = 0
  private var isDarkMode: Bool = false
  private var activeColorHex: String = "#111318"
  private var inactiveColorHex: String = "#8A909B"
  private var inactiveLabelHex: String = "#22262E"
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
      : UIColor(white: 0.0, alpha: 0.08)
  }

  public override func layoutSubviews() {
    super.layoutSubviews()
    segmentedControl.frame = bounds
  }

  public func setTitles(_ value: [String]) {
    if value == titles { return }
    let countChanged = value.count != titles.count
    titles = value
    if countChanged { rebuildSegments() } else { refreshSegmentImages() }
  }

  public func setIcons(_ value: [String]) {
    if value == icons { return }
    let countChanged = titles.isEmpty && value.count != icons.count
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

  public func setInactiveLabelColor(_ hex: String) {
    if inactiveLabelHex == hex { return }
    inactiveLabelHex = hex
    refreshSegmentImages()
  }

  private func segmentCount() -> Int {
    return max(titles.count, icons.count)
  }

  private func rebuildSegments() {
    let count = segmentCount()
    isUpdatingProgrammatically = true
    segmentedControl.removeAllSegments()
    for idx in 0..<count {
      segmentedControl.insertSegment(with: renderSegmentImage(at: idx, selected: idx == currentIndex), at: idx, animated: false)
    }
    if currentIndex >= 0 && currentIndex < count {
      segmentedControl.selectedSegmentIndex = currentIndex
    } else if count > 0 {
      currentIndex = 0
      segmentedControl.selectedSegmentIndex = 0
    }
    isUpdatingProgrammatically = false
  }

  private func refreshSegmentImages() {
    let count = min(segmentCount(), segmentedControl.numberOfSegments)
    guard count > 0 else { return }
    for idx in 0..<count {
      segmentedControl.setImage(renderSegmentImage(at: idx, selected: idx == currentIndex), forSegmentAt: idx)
    }
  }

  private func renderSegmentImage(at index: Int, selected: Bool) -> UIImage {
    let title = index < titles.count ? titles[index] : ""
    let symbolName: String
    if selected && index < selectedIcons.count && !selectedIcons[index].isEmpty {
      symbolName = selectedIcons[index]
    } else if index < icons.count && !icons[index].isEmpty {
      symbolName = icons[index]
    } else {
      symbolName = ""
    }

    let activeInk = parseHex(activeColorHex) ?? (isDarkMode ? UIColor.white : UIColor(red: 0.067, green: 0.075, blue: 0.094, alpha: 1))
    let inactiveIcon = parseHex(inactiveColorHex) ?? (isDarkMode ? UIColor(white: 0.58, alpha: 1) : UIColor(white: 0.55, alpha: 1))
    let inactiveLabel = parseHex(inactiveLabelHex) ?? (isDarkMode ? UIColor(white: 0.80, alpha: 1) : UIColor(red: 0.133, green: 0.149, blue: 0.180, alpha: 1))

    let iconColor = selected ? activeInk : inactiveIcon
    let labelColor = selected ? activeInk : inactiveLabel

    let symCfg = UIImage.SymbolConfiguration(pointSize: 19.5, weight: selected ? .semibold : .medium)
    let symImage = symbolName.isEmpty
      ? nil
      : UIImage(systemName: symbolName, withConfiguration: symCfg)?.withTintColor(iconColor, renderingMode: .alwaysOriginal)

    if title.isEmpty {
      return symImage ?? UIImage()
    }

    let font = UIFont.systemFont(ofSize: 10.5, weight: selected ? .semibold : .medium)
    let textAttrs: [NSAttributedString.Key: Any] = [
      .font: font,
      .foregroundColor: labelColor,
    ]
    let textSize = (title as NSString).size(withAttributes: textAttrs)

    let topPad: CGFloat = 2
    let iconBoxH: CGFloat = 23
    let gap: CGFloat = 2.5
    let canvasW = max(68, ceil(max(symImage?.size.width ?? 22, textSize.width)) + 10)
    let canvasH = ceil(topPad + iconBoxH + gap + textSize.height + topPad)
    let size = CGSize(width: canvasW, height: canvasH)

    let format = UIGraphicsImageRendererFormat.default()
    format.opaque = false
    let renderer = UIGraphicsImageRenderer(size: size, format: format)
    let img = renderer.image { _ in
      if let sym = symImage {
        let sx = (canvasW - sym.size.width) / 2
        let sy = topPad + (iconBoxH - sym.size.height) / 2
        sym.draw(in: CGRect(x: sx, y: sy, width: sym.size.width, height: sym.size.height))
      }
      let tx = (canvasW - textSize.width) / 2
      let ty = topPad + iconBoxH + gap
      (title as NSString).draw(at: CGPoint(x: tx, y: ty), withAttributes: textAttrs)
    }
    return img.withRenderingMode(.alwaysOriginal)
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
