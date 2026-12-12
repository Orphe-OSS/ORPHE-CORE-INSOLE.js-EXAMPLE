/* Adapt the toolkit-owned device to the lesson's existing sample/state interface. */
window.createMotionToolkitConnection = function ({ onSample, onState, onIntent }) {
  const device = window.cores[0];
  const { CORE_ACC_RANGES, CORE_GYRO_RANGES } = window.OrpheCoreInsoleJS;
  let name = '', rate = 0, count = 0, since = 0;
  let reconnect = false, connecting = false;
  const options = { autoReconnect: true, useSharedBridge: false };

  buildCoreToolkit(document.getElementById('toolkit_placeholder'), '', 0, 'SENSOR_VALUES', options);
  // The lesson needs acceleration and gyro together; step-only notifications supply neither.
  document.querySelector('#select_notify0 option[value="STEP_ANALYSIS"]').remove();
  // The generated modal needs a focus target for Bootstrap's focus trap and Escape.
  document.getElementById('settings_modal0').tabIndex = -1;
  for (const [id, label] of [
    ['icon_battery0', '電池残量 / Battery'],
    ['icon_led0', 'LED を切り替え / Change LED'],
    ['icon_settings0', '設定 / Settings']
  ]) {
    const control = document.getElementById(id);
    control.tabIndex = 0;
    control.setAttribute('role', 'button');
    control.setAttribute('aria-label', label);
    control.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      control.click();
    });
  }
  const toggle = document.getElementById('switch_ble0');
  // Capture before Toolkit's change listener; only Toolkit performs begin/reset.
  toggle.addEventListener('change', () => {
    reconnect = toggle.checked;
    connecting = toggle.checked;
    rate = 0;
    if (connecting) {
      since = 0;
      onIntent();
      onState('connecting');
    } else {
      onState('disconnected');
    }
  }, true);
  guardCoreToolkitBluetooth({ coreIds: [0] });

  device.onEvent('onScan', value => { name = value ?? ''; });
  device.onEvent('onStartNotify', () => {
    if (!connecting) return;
    connecting = false;
    onState('connected');
  });
  device.onEvent('onDisconnect', () => {
    if (!connecting) onState(reconnect ? 'reconnecting' : 'disconnected');
  });
  device.onEvent('onReconnectSuccess', () => onState('connected'));
  device.onEvent('onReconnectFailed', () => {
    reconnect = false;
    onState('disconnected', 'failed');
  });
  device.onEvent('onError', error => {
    if (!connecting) return;
    connecting = false;
    reconnect = false;
    onState('disconnected', error?.name === 'NotFoundError' || /cancel/i.test(String(error?.message ?? error)) ? 'cancelled' : 'failed');
  });

  // Preserve the old wildcard subscription, physical units, timestamps and rate estimator.
  device.on('*', sample => {
    const acc = sample.converted_acc, gyro = sample.converted_gyro;
    if (!acc || !gyro) return;
    const now = performance.now();
    count += 1;
    if (now - since >= 1000) {
      rate = since ? count * 1000 / (now - since) : 0;
      count = 0;
      since = now;
    }
    onSample({ acc: [acc.x, acc.y, acc.z], gyro: [gyro.x, gyro.y, gyro.z], timestamp: sample.timestamp });
  });

  return {
    get name() { return name; },
    get rate() { return rate; },
    get range() {
      const range = device.profile.device_information?.range;
      return { acc: CORE_ACC_RANGES[range?.acc] ?? 16, gyro: CORE_GYRO_RANGES[range?.gyro] ?? 2000 };
    },
    get connected() { return device.isConnected(); },
    // The existing demo transition may request a disconnect; use the same Toolkit switch.
    disconnect() { if (toggle.checked) toggle.click(); }
  };
};
