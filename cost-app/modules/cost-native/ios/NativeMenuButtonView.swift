import ExpoModulesCore
import UIKit

// 自定义 UIButton（type: .custom）：
// - 彻底消除 UIButton(type: .system) 触摸时出现的矩形白块高亮；
// - 严格按连续圆角（椭圆胶囊）裁剪触控反馈与 UIContextMenu 预览路径；
// - 支持 multiSelect 模式下使用 .keepsMenuPresented + updateVisibleMenu 原位多选不收起。
private final class CapsuleMenuButton: UIButton {
  var pillCornerRadius: CGFloat = 17
  var isDarkMode: Bool = false
  var onMenuWillDisplay: (() -> Void)?
  var onMenuWillEnd: (() -> Void)?

  private func effectiveRadius() -> CGFloat {
    let halfMin = min(bounds.width, bounds.height) / 2
    if halfMin <= 0 { return pillCornerRadius }
    return min(pillCornerRadius, halfMin)
  }

  override var isHighlighted: Bool {
    didSet {
      guard isHighlighted != oldValue else { return }
      let color: UIColor = isHighlighted
        ? (isDarkMode ? UIColor(white: 1.0, alpha: 0.10) : UIColor(white: 0.0, alpha: 0.055))
        : .clear
      UIView.animate(withDuration: isHighlighted ? 0.08 : 0.18) {
        self.backgroundColor = color
      }
    }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    layer.cornerCurve = .continuous
    layer.cornerRadius = effectiveRadius()
    clipsToBounds = true
  }

  override func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    willDisplayMenuFor configuration: UIContextMenuConfiguration,
    animator: UIContextMenuInteractionAnimating?
  ) {
    super.contextMenuInteraction(interaction, willDisplayMenuFor: configuration, animator: animator)
    onMenuWillDisplay?()
  }

  override func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    willEndFor configuration: UIContextMenuConfiguration,
    animator: UIContextMenuInteractionAnimating?
  ) {
    super.contextMenuInteraction(interaction, willEndFor: configuration, animator: animator)
    onMenuWillEnd?()
  }
}

public final class NativeMenuButtonView: ExpoView {
  private struct MenuItemDTO: Decodable {
    let id: String
    let title: String
    let subtitle: String?
    let symbol: String?
    let selected: Bool?
    let destructive: Bool?
  }

  private let button = CapsuleMenuButton(type: .custom)
  private var itemsJsonValue: String = "[]"
  private var parsedItems: [MenuItemDTO] = []
  private var selectedIds: Set<String> = []
  private var menuTitleValue: String = ""
  private var isDarkMode: Bool = false
  private var multiSelectMode: Bool = false
  private var isMenuOpen: Bool = false
  private var cornerRadiusValue: CGFloat = 17

  let onSelect = EventDispatcher()

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    backgroundColor = .clear
    clipsToBounds = false

    button.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    button.showsMenuAsPrimaryAction = true
    button.adjustsImageWhenHighlighted = false
    button.backgroundColor = .clear
    button.onMenuWillDisplay = { [weak self] in
      self?.isMenuOpen = true
    }
    button.onMenuWillEnd = { [weak self] in
      guard let self = self else { return }
      self.isMenuOpen = false
      self.button.menu = self.buildMenu()
    }
    addSubview(button)
  }

  public override func layoutSubviews() {
    super.layoutSubviews()
    if button.frame != bounds {
      button.frame = bounds
    }
    let halfMin = min(bounds.width, bounds.height) / 2
    let r = halfMin > 0 ? min(cornerRadiusValue, halfMin) : cornerRadiusValue
    layer.cornerCurve = .continuous
    layer.cornerRadius = r
    clipsToBounds = true
    button.pillCornerRadius = r
    button.layer.cornerCurve = .continuous
    button.layer.cornerRadius = r
    button.clipsToBounds = true
  }

  public func setItemsJson(_ value: String) {
    if value == itemsJsonValue { return }
    itemsJsonValue = value
    if let data = value.data(using: .utf8),
       let items = try? JSONDecoder().decode([MenuItemDTO].self, from: data) {
      parsedItems = items
      selectedIds = Set(items.filter { $0.selected == true }.map { $0.id })
    } else {
      parsedItems = []
      selectedIds = []
    }
    syncMenu()
  }

  public func setMenuTitle(_ value: String) {
    if value == menuTitleValue { return }
    menuTitleValue = value
    syncMenu()
  }

  public func setIsDark(_ isDark: Bool) {
    if isDarkMode == isDark && overrideUserInterfaceStyle != .unspecified { return }
    isDarkMode = isDark
    button.isDarkMode = isDark
    let style: UIUserInterfaceStyle = isDark ? .dark : .light
    overrideUserInterfaceStyle = style
    button.overrideUserInterfaceStyle = style
  }

  public func setCornerRadius(_ value: Double) {
    cornerRadiusValue = CGFloat(max(0, value))
    button.pillCornerRadius = cornerRadiusValue
    setNeedsLayout()
  }

  public func setMultiSelect(_ value: Bool) {
    if multiSelectMode == value { return }
    multiSelectMode = value
    syncMenu()
  }

  private func syncMenu() {
    if isMenuOpen && multiSelectMode, let interaction = button.contextMenuInteraction {
      interaction.updateVisibleMenu { [weak self] visibleMenu in
        guard let self = self else { return visibleMenu }
        return visibleMenu.replacingChildren(self.buildActions())
      }
    } else {
      button.menu = buildMenu()
    }
  }

  private func buildActions() -> [UIAction] {
    var baseAttrs: UIMenuElement.Attributes = []
    if multiSelectMode {
      if #available(iOS 16.0, *) {
        baseAttrs.insert(.keepsMenuPresented)
      }
    }

    return parsedItems.map { item in
      let img = (item.symbol?.isEmpty == false) ? UIImage(systemName: item.symbol!) : nil
      var attrs = baseAttrs
      if item.destructive == true { attrs.insert(.destructive) }
      let isOn = selectedIds.contains(item.id)
      let action = UIAction(
        title: item.title,
        image: img,
        identifier: UIAction.Identifier("cost.menu.\(item.id)"),
        attributes: attrs,
        state: isOn ? .on : .off
      ) { [weak self] _ in
        guard let self = self else { return }
        if self.multiSelectMode {
          if self.selectedIds.contains(item.id) {
            if self.selectedIds.count > 1 {
              self.selectedIds.remove(item.id)
            }
          } else {
            self.selectedIds.insert(item.id)
          }
          self.syncMenu()
        }
        self.onSelect(["id": item.id])
      }
      if #available(iOS 15.0, *), let sub = item.subtitle, !sub.isEmpty {
        action.subtitle = sub
      }
      return action
    }
  }

  private func buildMenu() -> UIMenu? {
    guard !parsedItems.isEmpty else { return nil }
    return UIMenu(title: menuTitleValue, children: buildActions())
  }
}
