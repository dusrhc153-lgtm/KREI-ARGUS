#!/usr/bin/env bash
# 갤럭시(안드로이드) 위젯 앱 만들기 → downloads/widget/KREI-ARGUS-widget.apk
# 준비(우분투): apt-get install aapt apksigner zipalign dalvik-exchange libandroid-23-java default-jdk-headless
#   컴파일에는 안드로이드 34의 android.jar가 필요합니다: https://dl.google.com/android/repository/platform-34-ext12_r01.zip → ANDROID_JAR=…/android.jar
# 서명 열쇠는 공개 저장소에 두지 않습니다. 열쇠가 바뀌면 이미 설치한 휴대폰에서 업데이트가 되지 않습니다.
#   KEYSTORE=열쇠파일 KEYPASS=비밀번호 bash widget/android/build.sh
# 고쳐서 다시 낼 때는 AndroidManifest.xml의 versionCode를 1 올리세요.
set -euo pipefail
cd "$(dirname "$0")"
JAR=${ANDROID_JAR:?안드로이드 34의 android.jar 경로를 적어 주세요}
RES=${RES_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
OUT=${OUT:-$(mktemp -d)}; mkdir -p "$OUT/gen" "$OUT/cls"
aapt package -f -m -J "$OUT/gen" -M AndroidManifest.xml -S res -I "$RES" -0 arsc -F "$OUT/app.ap_"
javac -nowarn -encoding UTF-8 -source 8 -target 8 -bootclasspath "$JAR" -d "$OUT/cls" $(find src "$OUT/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=23 --output="$OUT/classes.dex" "$OUT/cls"
cp "$OUT/app.ap_" "$OUT/raw.apk"; (cd "$OUT" && aapt add raw.apk classes.dex >/dev/null)
zipalign -f 4 "$OUT/raw.apk" "$OUT/aligned.apk"
mkdir -p ../../downloads/widget
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYPASS --v4-signing-enabled false --out ../../downloads/widget/KREI-ARGUS-widget.apk "$OUT/aligned.apk"
apksigner verify --min-sdk-version 23 --verbose ../../downloads/widget/KREI-ARGUS-widget.apk | head -5
