#!/bin/bash
# ================================================================
# diy-part1.sh —— 只做一件事：拉取可选插件到 package/custom
# 运行目录: ponwrt 源码根目录（feeds 安装之后、加载 .config 之前）
#
# 用法：把需要的插件开关改成 true，再到 configs/<机型>.config 里
#       把对应 "# CONFIG_PACKAGE_xxx is not set" 改成 "=y"
# ================================================================

echo "=========================================="
echo "拉取可选插件 (diy-part1.sh)"
echo "=========================================="

# ---------------------------------------------------------
# 去掉上游 luci-app-pon #16 在概览页新增的「光模块」卡片（26_pon.js）
# 我们自己有 files/.../15_pon.js（PON 光模块：收/发光功率、速率、连接数），
# 两张卡重复。feeds 是每次编译重新拉的，这里删掉上游文件让它不进固件。
# ---------------------------------------------------------
PON26="feeds/pon_userspace/luci-app-pon/htdocs/luci-static/resources/view/status/include/26_pon.js"
if [ -f "$PON26" ]; then
	rm -f "$PON26"
	echo "已移除上游 luci-app-pon 的光模块卡片 (26_pon.js)"
fi

# ---------------------------------------------------------
# ImmortalWrt 2026-12-20 起把 Rust 工具链从 packages feed 移入主仓
# (feeds/packages/lang/rust/rust-package.mk 删除，改在 include/)。
# pbs05/openwrt-pon-userspace 的两个 Rust 包仍 include 旧路径，做兼容修正：
#   1) 改指 $(INCLUDE_DIR)/rust-package.mk
#   2) 主仓 rust 工具链（CONFIG_RUST_TOOLCHAIN_PREBUILT）替代已移除的
#      packages feed rust/host，故 build dep 改为 +libstd-rust；
#   3) 新 rust-package.mk 默认 --offline（要求 vendor tarball）；且
#      include/package.mk 会覆盖 PKG_SKIP_DOWNLOAD，故在 include 之后
#      直接覆盖 CARGO_PKG_ARGS:=--locked，允许在线拉 crates 并遵守 Cargo.lock。
# ---------------------------------------------------------
for mk in feeds/pon_userspace/airoha-pon-daemons/Makefile feeds/pon_userspace/airoha-ponctl/Makefile; do
	if [ -f "$mk" ] && grep -qF 'feeds/packages/lang/rust/rust-package.mk' "$mk"; then
		sed -i 's|.*rust-package.mk$|include $(INCLUDE_DIR)/rust-package.mk|' "$mk"
		sed -i 's|^PKG_BUILD_DEPENDS:=rust/host$|PKG_BUILD_DEPENDS:=+libstd-rust|' "$mk"
		sed -i '/^PKG_SKIP_DOWNLOAD:=1$/d' "$mk"
		sed -i 's|^  DEPENDS:=\$(RUST_ARCH_DEPENDS)|  DEPENDS:=$(RUST_PKG_DEPENDS)|' "$mk"
		sed -i 's|^include \$(INCLUDE_DIR)/rust-package.mk$|include $(INCLUDE_DIR)/rust-package.mk\nCARGO_PKG_ARGS:=--locked|' "$mk"
		echo "已修正 Rust 工具链兼容: $mk"
	fi
done

PKG_DIR="package/custom"
mkdir -p "$PKG_DIR"

# ---------------------------------------------------------
# 插件开关
# 默认开启：Airoha SoC 状态页（config 里已 =y，必须拉否则 defconfig 会剔除）
#
# 温度不再用 luci-app-temp-status —— 由 autocore 的 /sbin/tempinfo 提供，
# 见 files/sbin/tempinfo（概览页「温度」行：CPU / WiFi / PON 温度 + 光功率）
# ---------------------------------------------------------
ADD_AIROHA_NPU=true    # luci-app-airoha-npu：Airoha SoC 状态页（NPU/CPU/Frame Engine/PPE）
ADD_FLUENT=true       # luci-theme-fluent：Fluent 2 风格主题
ADD_FLUENT_LITE=false  # luci-theme-fluent-lite：轻量版（与 fluent 互斥，二选一）
ADD_FLUENT_DASH=false  # luci-mod-fluentdashboard：可选状态概览卡片
ADD_PASSWALL=false     # luci-app-passwall（含依赖源）
ADD_OPENCLASH=false    # luci-app-openclash ⚠ 依赖 Ruby/Rust，编译极慢
ADD_MOSDNS=false       # luci-app-mosdns + v2ray-geodata
ADD_LUCKY=false        # luci-app-lucky（DDNS + socat）
ADD_TAILSCALE=false    # luci-app-tailscale
ADD_OPENLIST=false     # luci-app-openlist2（alist/openlist 挂载）
ADD_SMARTDNS=false     # luci-app-smartdns
ADD_EASYTIER=false     # luci-app-easytier（另需 kmod-tun + easytier 本体，Rust 编译较慢）
ADD_POWEROFF=false     # luci-app-poweroffdevice（关机）
ADD_OWQ_WOL=false      # luci-app-owq-wol（网络唤醒，依赖 etherwake）
ADD_WATCHDOG=false     # luci-app-watchdog（看门狗，包在子目录，需特殊处理）
ADD_TASKPLAN=false     # luci-app-taskplan（定时任务）
ADD_OAF=false          # luci-app-oaf（应用过滤，含内核模块，高风险）
ADD_LUCI_APP=true       # qwe3017/luci-app 仓库（monorepo）
                        #   ├─ luci-app-natmode     NAT 类型三选一（网络 → NAT 类型）
                        #   └─ luci-app-pon-status  PON 光模块卡片（概览页「系统」下一格）

clone() {  # clone <url> <dir> [branch]
  local url="$1" dir="$2" br="$3"
  [ -d "$dir" ] && { echo "已存在，跳过: $dir"; return 0; }
  echo "--- git clone $url -> $dir ---"
  if [ -n "$br" ]; then
    git clone --depth 1 -b "$br" "$url" "$dir" 2>&1 | tail -3
  else
    git clone --depth 1 "$url" "$dir" 2>&1 | tail -3
  fi
  if [ -d "$dir" ]; then
    echo "✅ 克隆成功: $dir"
    return 0
  fi
  echo "::error::克隆失败: $url"
  return 1
}

# =========================================================
# qwe3017/luci-app —— 两个 LuCI 插件的来源
#
# 这是一个 monorepo，结构为：
#   luci-app/
#   ├── luci-app-natmode/
#   └── luci-app-pon-status/
# =========================================================
if [ "$ADD_LUCI_APP" = "true" ]; then
  LUCI_APP_URL="https://github.com/qwe-qaq/luci-app"
  LUCI_APP_TMP="$(mktemp -d)/luci-app"

  if ! clone "$LUCI_APP_URL" "$LUCI_APP_TMP" main; then
    echo "::error::qwe3017/luci-app 拉取失败，natmode / pon-status 会被 defconfig 剔除"
    exit 1
  fi

  for p in luci-app-natmode luci-app-pon-status; do
    if [ ! -f "$LUCI_APP_TMP/$p/Makefile" ]; then
      echo "::error::$LUCI_APP_TMP/$p/Makefile 不存在，包无法被索引"
      exit 1
    fi
    rm -rf "$PKG_DIR/$p"
    cp -r "$LUCI_APP_TMP/$p" "$PKG_DIR/"
    echo "✅ 已拷贝: $p  (版本 $(grep -m1 '^PKG_VERSION' "$PKG_DIR/$p/Makefile" 2>/dev/null | sed 's/PKG_VERSION:=//'))"
  done

  rm -rf "$LUCI_APP_TMP"
fi

# --- Airoha SoC 状态页（NPU 卸载 / CPU 频率 / Frame Engine / PPE 流表）---
# 包名由目录名决定（luci.mk: PKG_NAME ?= $(notdir ${CURDIR})），
# 目录必须是 luci-app-airoha-npu，否则 config 里的符号对不上。
#
# 源用 luanmuc/luci-app-airoha-npu（rchen14b 的 fork 改进版）：
#   - 自带 po/zh_Hans 完整中文翻译（48 条）
#   - 无 rchen14b 那种「根目录 + 同名子目录」重复结构，feed 索引不会中断
#   - 修了 luci.mk 的 include 路径、加了独立 CPU 温度与 PLL 备用频率
if [ "$ADD_AIROHA_NPU" = "true" ]; then
  if ! clone https://github.com/luanmuc/luci-app-airoha-npu "$PKG_DIR/luci-app-airoha-npu" main; then
    echo "::error::luci-app-airoha-npu 拉取失败，后续 defconfig 会静默剔除该包"
    exit 1
  fi

  # 包名校验：Makefile 必须存在，否则 buildroot 扫不到这个包
  if [ ! -f "$PKG_DIR/luci-app-airoha-npu/Makefile" ]; then
    echo "::error::$PKG_DIR/luci-app-airoha-npu/Makefile 不存在，包无法被索引"
    exit 1
  fi
  echo "   版本: $(grep -m1 '^PKG_VERSION' "$PKG_DIR/luci-app-airoha-npu/Makefile" 2>/dev/null)"

  # =========================================================
  # 关键：po 文件名必须改成 airoha-npu.po
  #
  # luci.mk 的 i18n install 规则：
  #   po2lmo $(po) → $(LUCI_LIBRARYDIR)/i18n/$(basename $(notdir $(po))).$(lang).lmo
  # 即 lmo 名取自 po 文件主名。而运行时按
  #   LUCI_BASENAME = $(patsubst luci-app-%,%,luci-app-airoha-npu) = airoha-npu
  # 查找 lmo。上游两份 po 都叫 luci-app-airoha-npu.po，
  # 会生成 luci-app-airoha-npu.zh-cn.lmo，前端找不到 → 中文不生效。
  # 官方 app 都是 basename 命名（firewall.po / package-manager.po / pon.po）。
  # =========================================================
  PODIR="$PKG_DIR/luci-app-airoha-npu/po"
  if [ -f "$PODIR/zh_Hans/luci-app-airoha-npu.po" ]; then
    # 确保 Language 头是 zh_Hans（上游头部缺该字段时 po2lmo 可能识别异常）
    grep -q '^"Language:' "$PODIR/zh_Hans/luci-app-airoha-npu.po" || \
      sed -i 's/^msgstr ""$/msgstr ""\n"Language: zh_Hans\\n"/' "$PODIR/zh_Hans/luci-app-airoha-npu.po"
    mv "$PODIR/zh_Hans/luci-app-airoha-npu.po" "$PODIR/zh_Hans/airoha-npu.po"
    echo "✅ po 改名: luci-app-airoha-npu.po -> airoha-npu.po（luci.mk 按 LUCI_BASENAME 查找）"
  fi
  if [ -f "$PODIR/es/luci-app-airoha-npu.po" ]; then
    mv "$PODIR/es/luci-app-airoha-npu.po" "$PODIR/es/airoha-npu.po"
  fi
  echo "   po/zh_Hans: $(ls -1 "$PODIR/zh_Hans/" 2>/dev/null | tr '\n' ' ')"

  # PPE 流表筛选已由随包自带的 status.js（Enceka v1.4.0+）原生提供，
  # 不再用 .github/airoha-npu/status.js 覆盖——那份旧版只有 BND/UNB 过滤器，
  # 会把包内的新版前端（实时拓扑/趋势图/多频 WiFi）降级成旧 UI，并丢掉新中文。
fi

# ---- Web 刷机保留配置卡住修复（vendor 覆盖）----
# 上游 immortalwrt/luci 的 flash.js 有两个坑，导致 WEB 保留配置升级卡住：
#   ① fs.exec 是发射后不管，写死 5 秒就 awaitReconnect —— 设备还在打包
#      配置没下线，页面提前重连失败；
#   ② rpcd 的 exec 有 30 秒超时，大配置 gzip 打包超时会强杀 sysupgrade。
# 这里先修 ①：把 flash.js 换成修改版，等 pingDevice 探测到 uhttpd 真下线
# 才开始 awaitReconnect，并轮询 /tmp/sysupgrade.err 上抛错误（需 ACL 读权限）。
# 改动以完整文件存于 .github/luci-flash/，每次编译覆盖 feeds/luci 源文件。
# 注意：②(sysupgrade 后台解耦) 本次未启用，需要时再改 package/base-files/.../sysupgrade。
FLASH_VENDOR_DIR="$PWD/.github/luci-flash"
FLASH_JS_SRC="$FLASH_VENDOR_DIR/flash.js"
FLASH_ACL_SRC="$FLASH_VENDOR_DIR/luci-mod-system.json"
FLASH_JS_DST="feeds/luci/modules/luci-mod-system/htdocs/luci-static/resources/view/system/flash.js"
FLASH_ACL_DST="feeds/luci/modules/luci-mod-system/root/usr/share/rpcd/acl.d/luci-mod-system.json"
if [ -f "$FLASH_JS_SRC" ] && [ -f "$FLASH_ACL_SRC" ]; then
  if [ -f "$FLASH_JS_DST" ] && [ -f "$FLASH_ACL_DST" ]; then
    cp -f "$FLASH_JS_SRC" "$FLASH_JS_DST"
    cp -f "$FLASH_ACL_SRC" "$FLASH_ACL_DST"
    echo "✅ Web 刷机修复已覆盖: flash.js（等真下线再重连）+ ACL（sysupgrade.err 读权限）"
    echo "   ② sysupgrade 后台解耦未启用（方案 A）"
  else
    echo "::warning::未找到 luci-mod-system 目标文件，Web 刷机修复跳过: $FLASH_JS_DST"
  fi
else
  echo "::warning::未找到 vendored Web 刷机修复文件: $FLASH_VENDOR_DIR"
fi

# --- passwall ---
if [ "$ADD_PASSWALL" = "true" ]; then
  clone https://github.com/xiaorouji/openwrt-passwall-packages "$PKG_DIR/openwrt-passwall-packages" main
  clone https://github.com/xiaorouji/openwrt-passwall "$PKG_DIR/openwrt-passwall" main
  rm -rf "$PKG_DIR/openwrt-passwall/luci-app-passwall2" 2>/dev/null
fi

# --- openclash ---
if [ "$ADD_OPENCLASH" = "true" ]; then
  echo "::warning::OpenClash 会触发 Ruby/Rust 编译，耗时极长"
  clone https://github.com/vernesong/OpenClash "$PKG_DIR/OpenClash" master
  mv "$PKG_DIR/OpenClash/luci-app-openclash" "$PKG_DIR/luci-app-openclash" 2>/dev/null
  rm -rf "$PKG_DIR/OpenClash"
fi

# --- mosdns ---
if [ "$ADD_MOSDNS" = "true" ]; then
  clone https://github.com/sbwml/luci-app-mosdns "$PKG_DIR/luci-app-mosdns" v5
  clone https://github.com/sbwml/v2ray-geodata "$PKG_DIR/v2ray-geodata" master
fi

# --- lucky ---
if [ "$ADD_LUCKY" = "true" ]; then
  clone https://github.com/sirpdboy/luci-app-lucky "$PKG_DIR/luci-app-lucky" main
fi

# --- tailscale ---
if [ "$ADD_TAILSCALE" = "true" ]; then
  clone https://github.com/asvow/luci-app-tailscale "$PKG_DIR/luci-app-tailscale" main
fi

# --- openlist2 ---
if [ "$ADD_OPENLIST" = "true" ]; then
  clone https://github.com/sbwml/luci-app-openlist2 "$PKG_DIR/luci-app-openlist2" main
fi

if [ "$ADD_SMARTDNS" = "true" ]; then
  clone https://github.com/pymumu/luci-app-smartdns "$PKG_DIR/luci-app-smartdns" master
  clone https://github.com/pymumu/smartdns "$PKG_DIR/smartdns" master
fi
# --- luci-theme-fluent ---
# ⚠ 包在仓库的 package/ 子目录下，不能直接 clone 到 package/custom，
#   必须把子目录拷出来，否则 buildroot 扫不到 Makefile
if [ "$ADD_FLUENT" = "true" ] || [ "$ADD_FLUENT_LITE" = "true" ] || [ "$ADD_FLUENT_DASH" = "true" ]; then
  FLUENT_TMP="$(mktemp -d)/fluent"
  clone https://github.com/LazuliKao/luci-theme-fluent "$FLUENT_TMP" main

  for p in luci-theme-fluent luci-theme-fluent-lite luci-mod-fluentdashboard; do
    case "$p" in
      luci-theme-fluent)        [ "$ADD_FLUENT" = "true" ] || continue ;;
      luci-theme-fluent-lite)   [ "$ADD_FLUENT_LITE" = "true" ] || continue ;;
      luci-mod-fluentdashboard) [ "$ADD_FLUENT_DASH" = "true" ] || continue ;;
    esac
    [ -d "$FLUENT_TMP/package/$p" ] || { echo "::error::$p 不存在"; continue; }
    rm -rf "$PKG_DIR/$p"
    cp -a "$FLUENT_TMP/package/$p" "$PKG_DIR/$p"
    echo "✅ 已拷贝: $p"
  done
  rm -rf "$FLUENT_TMP"
fi

if [ "$ADD_EASYTIER" = "true" ]; then
  clone https://github.com/EasyTier/luci-app-easytier "$PKG_DIR/luci-app-easytier" main
fi
if [ "$ADD_POWEROFF" = "true" ]; then
  clone https://github.com/sirpdboy/luci-app-poweroffdevice "$PKG_DIR/luci-app-poweroffdevice" main
fi
if [ "$ADD_OWQ_WOL" = "true" ]; then
  clone https://github.com/isalikai/luci-app-owq-wol "$PKG_DIR/luci-app-owq-wol" main
fi
if [ "$ADD_TASKPLAN" = "true" ]; then
  clone https://github.com/sirpdboy/luci-app-taskplan "$PKG_DIR/luci-app-taskplan" main
fi
if [ "$ADD_WATCHDOG" = "true" ]; then   # 包在子目录，必须拷出子目录，不能整仓丢进去
  WD_TMP="$(mktemp -d)/wd"
  clone https://github.com/sirpdboy/luci-app-watchdog "$WD_TMP" main
  rm -rf "$PKG_DIR/luci-app-watchdog"
  cp -r "$WD_TMP/luci-app-watchdog" "$PKG_DIR/luci-app-watchdog"
  rm -rf "$WD_TMP"
fi
if [ "$ADD_OAF" = "true" ]; then
  clone https://github.com/destan19/OpenAppFilter "$PKG_DIR/OpenAppFilter" master
  for p in luci-app-oaf open-app-filter oaf; do
    cp -r "$PKG_DIR/OpenAppFilter/$p" "$PKG_DIR/" 2>/dev/null
  done
  rm -rf "$PKG_DIR/OpenAppFilter"
fi
# ---------------------------------------------------------
# 校验：默认开启的两个插件必须拉到，否则 defconfig 会静默剔除，
#       编出来的固件缺少状态页还不易察觉
# ---------------------------------------------------------
if [ "$ADD_AIROHA_NPU" = "true" ] && [ ! -d "$PKG_DIR/luci-app-airoha-npu" ]; then
  echo "::error::luci-app-airoha-npu 未拉到，config 里的 =y 会被 defconfig 剔除"
  exit 1
fi

# natmode / pon-status 来自 qwe3017/luci-app（config 里也是 =y）
for p in luci-app-natmode luci-app-pon-status; do
  if [ "$ADD_LUCI_APP" = "true" ] && [ ! -d "$PKG_DIR/$p" ]; then
    echo "::error::$p 未拉到，config 里的 =y 会被 defconfig 剔除"
    exit 1
  fi
done

# 注意：此块必须在下面的 prepare-tmpinfo 之前执行，否则包进不了
# tmp/.packageinfo 索引，CONFIG_PACKAGE_luci-app-onu=y 会被 make 静默忽略。
# ---------------------------------------------------------
# ONU UI：把 vendored 的 luci-app-onu（naoki66/OpenWrt_ONU_CONFIG 前端，
#   源码放在 .github/onu-ui/）拷进 package/custom。只拿 UI + 自带 helper，
#   daemon 仍用 pbs05 的（保留我们的 VLAN 累积补丁）。
#   与现有 luci-app-pon / luci-app-pon-status / luci-app-iptv 并存，菜单不冲突。
#   IPTV 页的实时 IGMP 子面板因 pbs05 ponctl 无 igmp 命令会显示空（已降级处理）。
# ---------------------------------------------------------
ONU_UI_SRC="$PWD/.github/onu-ui/luci-app-onu"
ONU_UI_DST="$PKG_DIR/luci-app-onu"
if [ -d "$ONU_UI_SRC" ]; then
  rm -rf "$ONU_UI_DST"
  cp -a "$ONU_UI_SRC" "$ONU_UI_DST"
  # init.d 与 libexec 脚本必须带 x 位，否则对应页面直接失效
  chmod 0755 "$ONU_UI_DST"/root/etc/init.d/* "$ONU_UI_DST"/root/usr/libexec/* 2>/dev/null || true
  echo "✅ ONU UI 已放入 $ONU_UI_DST"
else
  echo "::warning::未找到 vendored ONU UI 源码: $ONU_UI_SRC"
fi

# ---------------------------------------------------------
# 清理重复嵌套目录
# rchen14b/luci-app-airoha-npu 这个仓库有问题：包在根目录放了一份，
# 又在同名子目录 luci-app-airoha-npu/ 里放了完整一份（含 Makefile）。
# feeds 扫描会把两层都当成独立包，内层 dump 失败（报
# "feeds/custom/luci-app-airoha-npu/luci-app-airoha-npu"）会中断整个
# custom feed 的索引，导致 package/feeds/custom 压根不生成，
# 所有包符号都不存在。
# ---------------------------------------------------------
echo "--- 检查重复嵌套目录 ---"
for d in "$PKG_DIR"/*; do
  [ -d "$d" ] || continue
  n=$(basename "$d")
  if [ -d "$d/$n" ] && [ -f "$d/$n/Makefile" ]; then
    rm -rf "$d/$n"
    echo "✅ 已移除重复嵌套目录: $n/$n"
  fi
done

# ---------------------------------------------------------
# 让新包进入索引
#
#   ⚠️ 判据是 tmp/.packageinfo，不是 package/feeds/custom
#
#   OpenWrt 的 prepare-tmpinfo 直接扫 package/ 目录树：
#     include/scan.mk:  find -L package -mindepth 1 -maxdepth 5 -name Makefile
#   package/custom/<pkg>/Makefile 深度只有 3，本来就会被扫到，
#   **根本不需要注册 feed**。
#
#   以前那套 src-link custom feed 有两个问题：
#     ① feeds/custom 指向 package/custom，而 feeds/base 已经指向 ../package，
#        同一批 Makefile 被扫两遍，package-metadata.pl 按 Override 挑一个，
#        行为随扫描顺序漂移；
#     ② scripts/feeds 的 install_src() 里，$installed{$name} 已经非空
#        （就是 ① 扫出来的那份），于是直接 return 0，压根不建
#        package/feeds/custom/<pkg> 符号链接 ——
#        所以「package/feeds/custom 不存在」是**正常现象**，不是索引失败。
#        拿它当判据必然误报。
# ---------------------------------------------------------
if [ -n "$(ls -A "$PKG_DIR" 2>/dev/null)" ]; then

  # =========================================================
  # 强制重建索引
  #   只删 tmp/.packageinfo 是不够的：prepare-tmpinfo 有 scan_unchanged
  #   优化（拿 tmp/info/.scan-*.stamp 比 mtime），stamp 还在且没有更新的
  #   Makefile 时它会跳过扫描 —— 结果 .packageinfo 被删了却没人重建，
  #   索引反而空了。所以 stamp 也要一起删。
  # =========================================================
  rm -f tmp/.packageinfo tmp/.targetinfo
  rm -f tmp/info/.scan-packageinfo.stamp tmp/info/.scan-targetinfo.stamp
  rm -f tmp/.config-package.in tmp/.config-target.in

  echo ">>> make prepare-tmpinfo（重新扫描 package/ 树）"
  make -s prepare-tmpinfo OPENWRT_BUILD= 2>&1 | tail -5 || true

  echo "=========================================="
  echo "包索引校验（判据：tmp/.packageinfo）"
  echo "=========================================="
  echo "package/custom 内容："
  INDEX_MISS=""
  for d in "$PKG_DIR"/*; do
    [ -d "$d" ] || continue
    n=$(basename "$d")
    if [ ! -f "$d/Makefile" ]; then
      echo "  -  $n（无根 Makefile，视为源仓库/子包容器，跳过）"
      continue
    fi
    # 目录名即包名：buildroot 约定 PKG_NAME ?= $(notdir ${CURDIR})
    if grep -qx "Package: $n" tmp/.packageinfo 2>/dev/null; then
      echo "  ✅ $n"
    else
      echo "  ❌ $n —— tmp/.packageinfo 里查不到"
      INDEX_MISS="$INDEX_MISS $n"
      # 真实错误在这里（scan.mk 落盘路径 logs/<SCAN_DIR>/<相对目录>/dump.txt）
      for f in "logs/package/$n/dump.txt" "logs/package/custom/$n/dump.txt"; do
        [ -f "$f" ] && { echo "===== $f ====="; tail -25 "$f"; }
      done
    fi
  done
  echo "------------------------------------------"
  echo "luci.mk: $([ -f feeds/luci/luci.mk ] && echo '✓' || echo '✗ 缺失（luci app 无法解析）')"
  echo "tmp/.packageinfo 包总数: $(grep -c '^Package: ' tmp/.packageinfo 2>/dev/null || echo 0)"
  echo "=========================================="

  # 必装插件（config 里是 =y 的那几个）必须进索引，否则 defconfig 会静默剔除
  REQUIRED=""
  [ "$ADD_AIROHA_NPU" = "true" ] && REQUIRED="$REQUIRED luci-app-airoha-npu"
  if [ "$ADD_LUCI_APP" = "true" ]; then
    REQUIRED="$REQUIRED luci-app-natmode luci-app-pon-status"
  fi
  HARD_MISS=""
  for r in $REQUIRED; do
    grep -qx "Package: $r" tmp/.packageinfo 2>/dev/null || HARD_MISS="$HARD_MISS $r"
  done
  if [ -n "$HARD_MISS" ]; then
    echo "::error::以下必装插件未进入 tmp/.packageinfo，defconfig 会把 .config 里的 =y 静默剔除:$HARD_MISS"
    echo "  已索引缺失清单:$INDEX_MISS"
    exit 1
  fi
  [ -n "$INDEX_MISS" ] && echo "::warning::部分可选包未进入索引（不影响必装插件）:$INDEX_MISS"
else
  echo "未启用任何第三方插件"
fi

# ---------------------------------------------------------
#   luci-app-airoha-npu 客户端别名显示补丁
#
#   在 rpcd 生成 clients_meta 时，把 /etc/config/dhcp 静态租约的
#   alias 字段（显示专用、dnsmasq 不读）覆盖进客户端 name，让状态页/
#   WiFi 已连接列表显示中文别名，且不会因中文 hostname 拖垮 dnsmasq。
#   补丁本体: .github/airoha-npu-patches/0001-client-alias-display.patch
#   上游 Enceka 更新插件后可重新对位；已打过则幂等跳过。
# ---------------------------------------------------------
ALIAS_PATCH="$PWD/.github/airoha-npu-patches/0001-client-alias-display.patch"
NPU_RPCD="$PKG_DIR/luci-app-airoha-npu/root/usr/libexec/rpcd/luci.airoha_npu"
if [ -f "$ALIAS_PATCH" ] && [ -f "$NPU_RPCD" ]; then
  if grep -q 'aliasname' "$NPU_RPCD"; then
    echo "✅ NPU 客户端别名补丁已存在，跳过"
  else
    echo ">>> 应用 NPU 客户端别名补丁"
    if patch -p1 --batch --forward -d "$PKG_DIR/luci-app-airoha-npu" < "$ALIAS_PATCH"; then
      rm -f "$NPU_RPCD.orig"   # patch 备份别打进固件
      if grep -q 'aliasname' "$NPU_RPCD"; then
        echo "✅ NPU 客户端别名补丁已应用"
      else
        echo "::error::补丁命令成功但未检测到 aliasname，检查 rpcd"
        exit 1
      fi
    else
      echo "::error::NPU 客户端别名补丁应用失败——上游 rpcd 可能已变动，需 rebase 补丁"
      exit 1
    fi
  fi
else
  echo "::warning::未找到别名补丁($ALIAS_PATCH)或 NPU rpcd($NPU_RPCD)，跳过"
fi



# ---------------------------------------------------------
#   EN7572 前端驱动补齐 i2c-core 依赖（pon_drivers feed）
#
#   上游 12-19 的 airoha-pon-frontends 把 EN7572 开放给 AN7583，
#   驱动通过 i2c_transfer 访问光模块，但 KernelPackage/airoha-en7572
#   的 DEPENDS 漏了 +kmod-i2c-core，导致 an7583 全机型打包时报
#   "Package kmod-airoha-en7572 is missing dependencies ... i2c-core.ko"。
#   在 feed 安装后、defconfig 前幂等补上依赖；上游修复后可移除本段。
# ---------------------------------------------------------
PONFE_MK="feeds/pon_drivers/airoha-pon-frontends/Makefile"
if [ -f "$PONFE_MK" ]; then
  if grep -A4 '^define KernelPackage/airoha-en7572$' "$PONFE_MK" | grep -q 'kmod-i2c-core'; then
    echo "✅ en7572 的 i2c-core 依赖已存在，跳过"
  else
    echo ">>> 给 en7572 补齐 i2c-core 依赖"
    awk '
      /^define KernelPackage\/airoha-en7572$/ { inblk=1 }
      inblk && /^  DEPENDS:=/ && !done {
        sub(/ \+kmod-airoha-pon-frontend/, " +kmod-airoha-pon-frontend +kmod-i2c-core")
        done=1
      }
      inblk && /^endef$/ { inblk=0 }
      { print }
    ' "$PONFE_MK" > "${PONFE_MK}.new" && mv "${PONFE_MK}.new" "$PONFE_MK"
    if grep -A4 '^define KernelPackage/airoha-en7572$' "$PONFE_MK" | grep -q 'kmod-i2c-core'; then
      echo "✅ en7572 的 i2c-core 依赖已补齐"
    else
      echo "::error::en7572 i2c-core 依赖补丁未生效，检查 Makefile"
      exit 1
    fi
  fi
else
  echo "::warning::未找到 $PONFE_MK，跳过 en7572 依赖补丁"
fi

echo "🎉 diy-part1.sh 执行完毕"
