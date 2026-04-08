"use strict";

const Homey = require("homey");

class OpenCarWingsApp extends Homey.App {
  async onInit() {
    this.log("OpenCarWings app has been initialized");

    this.homey.flow.getActionCard("refresh_vehicle").registerRunListener(
      async ({ device }) => {
        await device.refreshVehicleData({ force: true });
        return true;
      },
    );

    this.homey.flow.getActionCard("start_climate").registerRunListener(
      async ({ device }) => {
        await device.startClimateControl();
        return true;
      },
    );

    this.homey.flow.getActionCard("stop_climate").registerRunListener(
      async ({ device }) => {
        await device.stopClimateControl();
        return true;
      },
    );

    this.homey.flow.getActionCard("start_charging").registerRunListener(
      async ({ device }) => {
        await device.startCharging();
        return true;
      },
    );
  }
}

module.exports = OpenCarWingsApp;
