shotram

## Install

```sh
npm install
```

## Run

```sh
npm run android
npm run ios
```

## iOS dependencies

This app uses CocoaPods for iOS dependencies. Keep `ios/Podfile` and run `pod install`.

The first time you clone the project, run the Ruby bundler to install CocoaPods itself:

```sh
bundle install
```

Then, and every time you update a native library, install the pods:

```sh
cd ios && bundle exec pod install
```

For more information, see the [CocoaPods Getting Started guide](https://guides.cocoapods.org/using/getting-started.html).

React Native 0.89 uses Swift Package Manager (SPM) for new apps. This app is still on CocoaPods because five of its libraries ship no `Package.swift` file. To try SPM later, run `cd ios && npx react-native spm add --deintegrate`. To go back, run `npx react-native spm deinit` and then `pod install`.
