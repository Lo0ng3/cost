import ExpoModulesCore
import UIKit

// 苹果液态玻璃背景视图：
// - Xcode 26 (macos-26) + iOS 26+：直接使用苹果官方 UIGlassEffect(style: .regular) + UICornerConfiguration；
// - Xcode 16 (macos-15 / macos-15-intel) 或 iOS 15~18：直接走系统高透毛玻璃 + 细腻玻璃高光描边，
//   避免在 SDK 18 二进制里动态实例化 UIGlassEffect 被 iOS 26 兼容模式静默跳过而变成全透明。
public final class LiquidGlassView: ExpoView {
  private let effectView = UIVisualEffectView(effect: nil)
  private var cornerRadiusValue: CGFloat = 24
  private var darkMode: Bool = false
  private var interactiveMode: Bool = true
  private var usingNativeGlass: Bool = false

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    backgroundColor = .clear
    clipsToBounds = false
    isUserInteractionEnabled = false

    effectView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    effectView.isUserInteractionEnabled = false
    effectView.backgroundColor = .clear
    addSubview(effectView)

    applyAppearance()
  }

  public override func layoutSubviews() {
    super.layoutSubviews()
    effectView.frame = bounds
    applyCorners()
  }

  public func setCornerRadius(_ value: Double) {
    cornerRadiusValue = CGFloat(max(0, value))
    setNeedsLayout()
  }

  public func setIsDark(_ value: Bool) {
    if darkMode == value && effectView.effect != nil { return }
    darkMode = value
    applyAppearance()
  }

  public func setInteractive(_ value: Bool) {
    if interactiveMode == value && effectView.effect != nil { return }
    interactiveMode = value
    applyAppearance()
  }

  private func applyCorners() {
    let halfMin = min(bounds.width, bounds.height) / 2
    #if compiler(>=6.2)
    if #available(iOS 26.0, *), usingNativeGlass {
      if halfMin > 0 && cornerRadiusValue >= halfMin - 1 {
        effectView.cornerConfiguration = .capsule()
      } else {
        effectView.cornerConfiguration = .corners(radius: .fixed(cornerRadiusValue))
      }
      return
    }
    #endif

    effectView.clipsToBounds = true
    effectView.layer.cornerCurve = .continuous
    effectView.layer.cornerRadius = halfMin > 0 ? min(cornerRadiusValue, halfMin) : cornerRadiusValue
  }

  private func applyAppearance() {
    effectView.overrideUserInterfaceStyle = darkMode ? .dark : .light

    #if compiler(>=6.2)
    if #available(iOS 26.0, *) {
      let glass = UIGlassEffect(style: .regular)
      glass.isInteractive = interactiveMode
      glass.tintColor = nil
      usingNativeGlass = true
      effectView.effect = glass
      effectView.clipsToBounds = false
      effectView.contentView.backgroundColor = .clear
      effectView.layer.borderWidth = 0
      effectView.layer.borderColor = nil
      applyCorners()
      return
    }
    #endif

    usingNativeGlass = false
    let blurStyle: UIBlurEffect.Style = darkMode ? .systemChromeMaterialDark : .systemChromeMaterialLight
    effectView.effect = UIBlurEffect(style: blurStyle)
    effectView.contentView.backgroundColor = darkMode
      ? UIColor(white: 0.16, alpha: 0.24)
      : UIColor(white: 1.0, alpha: 0.30)
    effectView.layer.borderWidth = 0.75
    effectView.layer.borderColor = darkMode
      ? UIColor(white: 1.0, alpha: 0.22).cgColor
      : UIColor(white: 1.0, alpha: 0.80).cgColor
    applyCorners()
  }
}
