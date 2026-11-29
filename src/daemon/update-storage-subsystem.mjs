// Antigravity Prism Viewer 更新、Git 热更、Addons 与卸载子系统（UpdateStorageSubsystem，无原型 Mixin，已移除存储归档与 GOMEMLIMIT）
import { UpdateService } from '../../sidecars/daemon/update-service.mjs';
import { AddonRegistry } from '../../sidecars/daemon/addon-registry.mjs';
import { PKG_VERSION } from './constants.mjs';
import {
  resolveGitRepoDir,
  getAutoUpdateSetting,
  inspectGitRepoState,
  executeGitPullHotReload,
  getUpdateChannelSetting,
  syncUpdateServiceChannel,
  extractExplicitUpdateChannel,
  buildCombinedUpdateStatus,
  runUpdateCheck,
  executeRepoAction,
} from './repo-update-coordinator.mjs';
import {
  handleAddonsAction,
  handleUninstallAction,
} from './addons-uninstall-actions.mjs';

export class UpdateStorageSubsystem {
  constructor({
    rootDir = '',
    gitRepoDir = null,
    overridePort = null,
    portFile = null,
    _testUpdateService = null,
    _testAddonRegistry = null,
    addonsDir = null,
    updateCheckInitialDelayMs = 45000,
    updateCheckIntervalMs = 6 * 60 * 60 * 1000,
    enableAutoUpdateTimer = true,
    getCdp = () => null,
    isRunning = () => false,
    log = () => {},
    sessionRegistry = null,
    channelOrchestrator = null,
    telemetry = null,
    getInspectGitRepoHook = null,
    invokeRebuildBundle = null,
    invokeApplyToEntry = null,
    invokeBroadcastConfigRefresh = null,
    invokeStop = null,
    getCdpPort = () => 0,
  } = {}) {
    this.rootDir = rootDir;
    this.gitRepoDir = gitRepoDir;
    this._overridePort = overridePort;
    this._portFile = portFile;
    this._getCdp = getCdp;
    this._isRunning = isRunning;
    this._log = log;
    this.sessionRegistry = sessionRegistry;
    this.channelOrchestrator = channelOrchestrator;
    this.telemetry = telemetry;
    this._getInspectGitRepoHook = getInspectGitRepoHook;
    this._invokeRebuildBundle = invokeRebuildBundle;
    this._invokeApplyToEntry = invokeApplyToEntry;
    this._invokeBroadcastConfigRefresh = invokeBroadcastConfigRefresh;
    this._invokeStop = invokeStop;
    this._getCdpPort = getCdpPort;

    this._sawLiveHost = false;
    this._isUninstalling = false;

    this._enableAutoUpdateTimer = enableAutoUpdateTimer !== false;
    const initDelayNum = Number(updateCheckInitialDelayMs);
    this._updateCheckInitialDelayMs = Number.isFinite(initDelayNum) ? Math.max(0, initDelayNum) : 45000;
    const intervalNum = Number(updateCheckIntervalMs);
    this._updateCheckIntervalMs = Number.isFinite(intervalNum) ? Math.max(1000, intervalNum) : 6 * 60 * 60 * 1000;
    this._updateInitialTimer = null;
    this._updateIntervalTimer = null;
    this._lastUpdateState = null;
    this._updateCheckInFlight = null;
    this._updateCheckInFlightChannel = null;

    const initialUpdateChannel = getUpdateChannelSetting(this);
    const cdp = this.getCdp();
    this.updateService =
      _testUpdateService ||
      new UpdateService({
        currentVersion: cdp?.PLUGIN_VERSION || PKG_VERSION,
        channel: initialUpdateChannel,
      });
    if (_testUpdateService && typeof _testUpdateService.setChannel === 'function') {
      try {
        _testUpdateService.setChannel(initialUpdateChannel);
      } catch {}
    }
    this.addonRegistry =
      _testAddonRegistry ||
      new AddonRegistry({
        rootDir: this.rootDir,
        ...(addonsDir ? { addonsDir } : {}),
      });
  }

  getCdp() { return this._getCdp(); }
  isRunning() { return Boolean(this._isRunning?.()); }
  log(m) { this._log?.(m); }
  getSessions() { return this.sessionRegistry?.sessions || new Map(); }
  getBrowserPort() { return this.sessionRegistry?.browserPort || 0; }
  getOverridePort() { return this._overridePort; }
  getPortFile() { return this._portFile; }
  getCdpPort() { return this._getCdpPort?.() || 0; }

  setRootDir(dir) {
    this.rootDir = dir;
  }

  markHostLive() {
    this._sawLiveHost = true;
  }

  updateConfigSetting(key, value) {
    return this.channelOrchestrator.updateConfigSetting(key, value);
  }

  invokeRebuildBundle(opts) {
    if (typeof this._invokeRebuildBundle === 'function') return this._invokeRebuildBundle(opts);
    return this.channelOrchestrator.rebuildBundle(opts);
  }

  invokeApplyToEntry(entry) {
    if (typeof this._invokeApplyToEntry === 'function') return this._invokeApplyToEntry(entry);
    return this.channelOrchestrator.applyToEntry(entry);
  }

  invokeBroadcastConfigRefresh() {
    if (typeof this._invokeBroadcastConfigRefresh === 'function') return this._invokeBroadcastConfigRefresh();
    return this.channelOrchestrator.broadcastConfigRefresh();
  }

  invokeStop(cleanPageDom) {
    if (typeof this._invokeStop === 'function') return this._invokeStop(cleanPageDom);
    return Promise.resolve();
  }

  resolveGitRepoDir() { return resolveGitRepoDir(this); }
  getAutoUpdateSetting() { return getAutoUpdateSetting(this); }
  async inspectGitRepoState(opts = {}) {
    if (typeof this._getInspectGitRepoHook === 'function') {
      const hook = this._getInspectGitRepoHook();
      if (typeof hook === 'function') return hook(opts);
    }
    return inspectGitRepoState(this, opts);
  }
  executeGitPullHotReload(gitState, actionName = 'pull') { return executeGitPullHotReload(this, gitState, actionName); }
  getUpdateChannelSetting(cfgOverride = null) { return getUpdateChannelSetting(this, cfgOverride); }
  syncUpdateServiceChannel(cfgOverride = null) { return syncUpdateServiceChannel(this, cfgOverride); }
  extractExplicitUpdateChannel(rawInput) { return extractExplicitUpdateChannel(rawInput); }
  buildCombinedUpdateStatus(opts = {}) { return buildCombinedUpdateStatus(this, opts); }
  runUpdateCheck(opts = {}) { return runUpdateCheck(this, opts); }
  executeRepoAction(rawInput = {}, secondArg = undefined) { return executeRepoAction(this, rawInput, secondArg); }

  handleAddonsAction(action, rawInput = {}) { return handleAddonsAction(this, action, rawInput); }
  handleUninstallAction(rawInput = {}) { return handleUninstallAction(this, rawInput); }

  startTimers() {
    if (this._enableAutoUpdateTimer) {
      this._updateInitialTimer = setTimeout(() => {
        this._updateInitialTimer = null;
        if (this.isRunning() && this.getAutoUpdateSetting() === 'on') {
          void this.runUpdateCheck({ force: false, manual: false, allowAutoApply: true }).catch(() => {});
        }
      }, this._updateCheckInitialDelayMs);
      this._updateInitialTimer?.unref?.();

      this._updateIntervalTimer = setInterval(() => {
        if (this.isRunning() && this.getAutoUpdateSetting() === 'on') {
          void this.runUpdateCheck({ force: false, manual: false, allowAutoApply: true }).catch(() => {});
        }
      }, this._updateCheckIntervalMs);
      this._updateIntervalTimer?.unref?.();
    }
  }

  stopTimers() {
    if (this._updateInitialTimer) {
      clearTimeout(this._updateInitialTimer);
      this._updateInitialTimer = null;
    }
    if (this._updateIntervalTimer) {
      clearInterval(this._updateIntervalTimer);
      this._updateIntervalTimer = null;
    }
  }
}
