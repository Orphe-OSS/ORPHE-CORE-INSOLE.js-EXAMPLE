// The real ORPHE CORE over Web Bluetooth. Everything the page needs from the SDK is in this file:
//
//   const { OrpheCoreInsole, coreProfile } = OrpheCoreInsoleJS;
//   const ble = new OrpheCoreInsole({ profile: coreProfile() });
//   ble.on('*', (sample) => …sample.converted_acc [G], sample.converted_gyro [deg/s]…);
//   await ble.begin('SENSOR_VALUES');

// index.html loads the SDK from the CDN with a <script>, which puts its public API in this global.
const { OrpheCoreInsole, coreProfile } = globalThis.OrpheCoreInsoleJS;

/** Whether this browser can open the CORE device picker. */
export const bluetoothAvailable = () => typeof navigator !== 'undefined' && 'bluetooth' in navigator;

/**
 * @param {object} handlers
 * @param {(sample: { acc: number[], gyro: number[], timestamp: number | undefined }) => void} handlers.onSample
 * @param {(state: 'disconnected'|'connecting'|'connected'|'reconnecting', detail?: string) => void} handlers.onState
 */
export function createDevice({ onSample, onState }) {
  let name = '';
  let rate = 0; // samples per second, measured
  let counted = 0;
  let countedSince = 0;
  let wanted = false; // the user asked for a connection (so a drop is a "reconnecting", not a "disconnected")
  let connecting = false;

  const ble = new OrpheCoreInsole({
    // also list devices whose name starts with "CR-" where the service filter does not match
    profile: coreProfile({ namePrefix: 'CR-' }),
    events: {
      onScan: (deviceName) => { name = deviceName ?? ''; },
      onDisconnect: () => {
        // the tail of an earlier disconnect() can arrive while the next connect() is under way
        if (!connecting) onState(wanted ? 'reconnecting' : 'disconnected');
      },
      onReconnectSuccess: () => onState('connected'),
      onReconnectFailed: () => { wanted = false; onState('disconnected', 'failed'); },
      onError: (error) => console.warn('[zupt-gait]', error),
    },
  });

  // One call per sample: 200 a second on a CORE 3.0 (four per Bluetooth notification).
  ble.on('*', (sample) => {
    const acc = sample.converted_acc;
    const gyro = sample.converted_gyro;
    if (!acc || !gyro) return;
    // The SDK's 'ble_frequency' counts notifications; a CORE 3.0 packs four samples into each.
    const now = performance.now();
    counted += 1;
    if (now - countedSince >= 1000) {
      rate = countedSince ? (counted * 1000) / (now - countedSince) : 0;
      counted = 0;
      countedSince = now;
    }
    onSample({ acc: [acc.x, acc.y, acc.z], gyro: [gyro.x, gyro.y, gyro.z], timestamp: sample.timestamp });
  });

  return {
    get name() { return name; },
    get rate() { return rate; },

    async connect() {
      if (connecting) return false;
      wanted = true;
      connecting = true;
      rate = 0;
      countedSince = 0;
      onState('connecting');
      try {
        await ble.begin('SENSOR_VALUES', { autoReconnect: true });
        if (!ble.isConnected()) throw new Error('not connected');
        connecting = false;
        onState('connected');
        return true;
      } catch (error) {
        console.warn('[zupt-gait] connect failed', error);
        connecting = false;
        wanted = false;
        // closing the browser's device chooser is not a failure worth a message
        const cancelled = error?.name === 'NotFoundError' || /cancel/i.test(String(error?.message ?? error));
        onState('disconnected', cancelled ? 'cancelled' : 'failed');
        return false;
      }
    },

    disconnect() {
      wanted = false;
      ble.stop();
      rate = 0;
      onState('disconnected');
    },
  };
}
