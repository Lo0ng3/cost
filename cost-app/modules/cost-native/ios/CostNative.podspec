Pod::Spec.new do |s|
  s.name             = 'CostNative'
  s.version          = '1.0.0'
  s.summary          = 'iOS native Liquid Glass, UIMenu, UISegmentedControl, Speech-to-Text, and file helpers for cost-app'
  s.description      = 'Native iOS UIKit (UIGlassEffect, UIMenu, UISegmentedControl) and Speech framework module for cost-app.'
  s.license          = 'MIT'
  s.author           = 'cost-app'
  s.homepage         = 'https://github.com/Lo0ng3/cost'
  s.platforms        = { :ios => '15.1' }
  s.swift_version    = '5.4'
  s.source           = { :git => 'https://github.com/Lo0ng3/cost.git', :tag => s.version.to_s }
  s.static_framework = true
  s.frameworks       = 'UIKit', 'Speech', 'AVFoundation'

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES'
  }

  s.source_files = '**/*.swift'
end
