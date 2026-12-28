import ExpoModulesCore
import UIKit

// 苹果真·原生液态玻璃背景视图（继承自印记 lifelog-app）：
// - iOS 26+：UIGlassEffect(style: .regular) + UICornerConfiguration；
// - 旧版 Xcode 编译在 iOS 26 真机运行时：动态加载 UIGlassEffect 兜底；
// - iOS 15~18：降级 systemUltraThinMaterial。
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

    if let glassClass = NSClassFromString("UIGlassEffect") as? NSObject.Type {
      let glassObj = glassClass.init()
      let setInteractiveSel = NSSelectorFromString("setInteractive:")
      if glassObj.responds(to: setInteractiveSel) {
        typealias SetBoolIMP = @convention(c) (AnyObject, Selector, Bool) -> Void
        let imp = glassObj.method(for: setInteractiveSel)
        let fn = unsafeBitCast(imp, to: SetBoolIMP.self)
        fn(glassObj, setInteractiveSel, interactiveMode)
      }
      if let visualEffect = glassObj as? UIVisualEffect {
        usingNativeGlass = true
        effectView.effect = visualEffect
        effectView.contentView.backgroundColor = .clear
        effectView.layer.borderWidth = 0
        effectView.layer.borderColor = nil
        applyCorners()
        return
      }
    }

    usingNativeGlass = false
    let blurStyle: UIBlurEffect.Style = darkMode ? .systemUltraThinMaterialDark : .systemUltraThinMaterialLight
    effectView.effect = UIBlurEffect(style: blurStyle)
    effectView.contentView.backgroundColor = .clear
    effectView.layer.borderWidth = 0.5
    effectView.layer.borderColor = darkMode
      ? UIColor(white: 1.0, alpha: 0.18).cgColor
      : UIColor(white: 1.0, alpha: 0.58).cgColor
    applyCorners()
  }
}
