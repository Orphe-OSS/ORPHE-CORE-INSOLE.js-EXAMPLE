// Use the toolkit-owned devices; keep the LED command consumers below unchanged.
const bles = window.cores;
for (let id = 0; id < 2; id++) {
    buildCoreToolkit(document.getElementById(id ? 'toolkit_placeholder1' : 'toolkit_placeholder'),
        '', id, 'STEP_ANALYSIS', { autoReconnect: false, useSharedBridge: false });
    bles[id].onEvent('onStartNotify', () => setLightControls(id, true));
    bles[id].onEvent('onDisconnect', () => setLightControls(id, false));
}
guardCoreToolkitBluetooth({ coreIds: [0, 1] });

function setLightControls(id, connected) {
    // Only enable commands after the SDK has started notifications.
    document.querySelector(`#slider${id}`).disabled = !connected;
    if (connected) document.querySelector(`#btnradio${id * 6 + 1}`).checked = true;
    for (let i = 6 * id; i < 6 + 6 * id; i++) {
        document.querySelector(`#btnradio${i}`).disabled = !connected;
    }
}


function sendLEDMessage(dom) {
    const json = JSON.parse(dom.value);
    const value = json.value;
    const id = json.id;
    if (value >= 0) {
        bles[id].commands.setLED(1, value).catch(console.error);
    }
    else {
        bles[id].commands.setLED(0, value).catch(console.error);
    }
}


document.querySelector('#slider0').addEventListener('change', function () {
    bles[0].commands.setLEDBrightness(Number(this.value)).catch(console.error);
});

document.querySelector('#slider1').addEventListener('change', function () {
    bles[1].commands.setLEDBrightness(Number(this.value)).catch(console.error);
});