import ExpoModulesCore
import UIKit

// 通用原生 iOS UIButton + UIMenu 下拉菜单覆盖层：
// 覆盖在任意液态玻璃按钮上方，点击即在按钮正下方（或紧贴按钮）弹出系统原生液态玻璃 UIMenu。
public final class NativeMenuButtonView: ExpoView {
  private struct MenuItemDTO: Decodable {
    let id: String
    let title: String
    let subtitle: String?
    let symbol: String?
    let selected: Bool?
    let destructive: Bool?
  }

  private let button = UIButton(type: .system)
  private var itemsJsonValue: String = "[]"
  private var menuTitleValue: String = ""
  private var isDarkMode: Bool = false

  let onSelect = EventDispatcher()

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    backgroundColor = .clear
    clipsToBounds = false

    button.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    button.showsMenuAsPrimaryAction = true
    button.backgroundColor = .clear
    addSubview(button)
  }

  public override func layoutSubviews() {
    super.layoutSubviews()
    if button.frame != bounds {
      button.frame = bounds
    }
  }

  public func setItemsJson(_ value: String) {
    if value == itemsJsonValue { return }
    itemsJsonValue = value
    rebuildMenu()
  }

  public func setMenuTitle(_ value: String) {
    if value == menuTitleValue { return }
    menuTitleValue = value
    rebuildMenu()
  }

  public func setIsDark(_ isDark: Bool) {
    if isDarkMode == isDark && overrideUserInterfaceStyle != .unspecified { return }
    isDarkMode = isDark
    let style: UIUserInterfaceStyle = isDark ? .dark : .light
    overrideUserInterfaceStyle = style
    button.overrideUserInterfaceStyle = style
  }

  private func rebuildMenu() {
    guard let data = itemsJsonValue.data(using: .utf8),
          let items = try? JSONDecoder().decode([MenuItemDTO].self, from: data) else {
      button.menu = nil
      return
    }
    let actions: [UIAction] = items.map { item in
      let img = (item.symbol?.isEmpty == false) ? UIImage(systemName: item.symbol!) : nil
      let attrs: UIMenuElement.Attributes = item.destructive == true ? [.destructive] : []
      let state: UIMenuElement.State = item.selected == true ? .on : .off
      let action = UIAction(title: item.title, image: img, attributes: attrs, state: state) { [weak self] _ in
        self?.onSelect(["id": item.id])
      }
      if #available(iOS 15.0, *), let sub = item.subtitle, !sub.isEmpty {
        action.subtitle = sub
      }
      return action
    }
    button.menu = UIMenu(title: menuTitleValue, children: actions)
  }
}
