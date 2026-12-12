/* Test-only observers. Wrap and forward real page subscriptions; never manufacture page data. */
(() => {
  const out = window.__connectCheck = { requests: [], alerts: [], calls: {}, devices: [], registrations: [] };
  window.alert = message => out.alerts.push(String(message));
  const request = navigator.bluetooth?.requestDevice.bind(navigator.bluetooth);
  if (request) navigator.bluetooth.requestDevice = async options => {
    out.requests.push({ active: navigator.userActivation.isActive, options });
    if (!navigator.userActivation.isActive) throw new DOMException('Chooser requires a user gesture', 'SecurityError');
    const device = await request(options);
    if (out.nextModel && device.fixture.kind === 'core') { device.fixture.model = out.nextModel; device.name = out.nextModel; }
    return device;
  };
  document.addEventListener('load', event => {
    if (!event.target.src?.endsWith('/orphe-core-insole.js')) return;
    const proto = window.OrpheCoreInsoleJS.OrpheCoreInsole.prototype;
    for (const method of ['on', 'onEvent', 'onRaw']) {
      const original = proto[method];
      proto[method] = function (name, handler, ...args) {
        if (!out.devices.includes(this)) out.devices.push(this);
        if (method === 'onRaw') { args = []; handler = name; name = 'raw'; }
        const stack = new Error().stack;
        // Keep SDK-internal subscribers out of page-handler counts.
        if (/orphe-core-insole(?:-toolkit)?\.js:\d/.test(stack.split('\n').slice(2, 4).join('\n'))) return method === 'onRaw' ? original.call(this, handler) : original.call(this, name, handler, ...args);
        const key = `${out.devices.indexOf(this)}:${method}:${name}:${out.registrations.length}`;
        out.registrations.push({ key, stack });
        const wrapped = function (...values) {
          out.calls[key] = (out.calls[key] || 0) + 1;
          return handler.apply(this, values);
        };
        return method === 'onRaw' ? original.call(this, wrapped) : original.call(this, name, wrapped, ...args);
      };
    }
  }, true);
  out.snapshot = () => ({
    requests: out.requests.slice(), alerts: out.alerts.slice(), calls: { ...out.calls },
    devices: out.devices.map(d => ({ id: d.id, profile: d.profile.kind || d.profile.constructor.name, connected: d.isConnected(), role: d.sharedBridgeRole, type: d.lastBeginType, name: d.transport.device?.name, identity: d.transport.device?.id })),
    switches: [...document.querySelectorAll('[id^="switch_ble"]')].map(e => ({ id: e.id, checked: e.checked, disabled: e.disabled })),
    kinds: [...document.querySelectorAll('.device-slot-kind')].map(e => ({ value: e.value, label: e.getAttribute('aria-label'), visible: !!e.getClientRects().length })),
    status: [...document.querySelectorAll('[role="status"], #connectionStatus, [id^="liveStatus"], [id^="status-"], [data-connection], .connection-status-text')].filter(e => e.getClientRects().length).map(e => e.textContent),
    replay: __replay.state, log: __replay.log.slice(),
    unsupported: /Bluetooth/.test(document.body.innerText) && /Chrome|Edge|Bluefy/.test(document.body.innerText),
    width: document.documentElement.scrollWidth,
  });
})();
