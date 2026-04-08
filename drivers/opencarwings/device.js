"use strict";

const Homey = require("homey");
const OpenCarWingsAPI = require("../../lib/OpenCarWingsAPI");

class OpenCarWingsDevice extends Homey.Device {
  async onInit() {
    this.log("OpenCarWings device has been initialized");

    const settings = this.getSettings();
    const store = this.getStore();

    this.api = new OpenCarWingsAPI({
      baseUrl: settings.serverUrl || store.serverUrl,
      username: store.username,
      password: store.password,
      vin: settings.vin || this.getData().id,
    });

    this._pollInterval = null;
    this._refreshPromise = null;

    this.registerCapabilityListener(
      "onoff.climate",
      this.onCapabilityClimate.bind(this),
    );
    this.registerCapabilityListener(
      "onoff_charging",
      this.onCapabilityCharging.bind(this),
    );

    await this.setCapabilityValue("refreshing_status", false).catch(this.error);

    try {
      await this.refreshVehicleData({ force: false });
    } catch (error) {
      this.error("Initial refresh failed:", error);
    }

    this.startPolling();
  }

  onDeleted() {
    if (this._pollInterval) {
      this.homey.clearInterval(this._pollInterval);
      this._pollInterval = null;
    }
  }

  startPolling() {
    if (this._pollInterval) {
      this.homey.clearInterval(this._pollInterval);
    }

    const settings = this.getSettings();
    const minutes = Math.max(1, Number(settings.pollInterval) || 15);
    this._pollInterval = this.homey.setInterval(
      () => this.refreshVehicleData({ force: false }).catch(this.error),
      minutes * 60 * 1000,
    );
  }

  async onSettings({ newSettings, changedKeys }) {
    if (changedKeys.includes("pollInterval")) {
      this.startPolling();
    }

    if (changedKeys.includes("serverUrl")) {
      this.api = new OpenCarWingsAPI({
        baseUrl: newSettings.serverUrl,
        username: this.getStore().username,
        password: this.getStore().password,
        vin: newSettings.vin || this.getData().id,
      });
    }

    await this.refreshVehicleData({ force: false });
  }

  async onCapabilityClimate(value) {
    if (value) {
      await this.startClimateControl();
    } else {
      await this.stopClimateControl();
    }

    return value;
  }

  async onCapabilityCharging(value) {
    if (value) {
      await this.startCharging();
    } else {
      throw new Error(
        "Stopping charging is not available through the OpenCARWINGS v1 Homey app yet.",
      );
    }

    return value;
  }

  async startClimateControl() {
    await this.api.startClimateControl();
    await this.refreshVehicleData({ force: true });
    return true;
  }

  async stopClimateControl() {
    await this.api.stopClimateControl();
    await this.refreshVehicleData({ force: true });
    return true;
  }

  async startCharging() {
    await this.api.startCharging();
    await this.refreshVehicleData({ force: true });
    return true;
  }

  async refreshVehicleData(options = {}) {
    if (this._refreshPromise) {
      return this._refreshPromise;
    }

    this._refreshPromise = (async () => {
      await this.setCapabilityValue("refreshing_status", true).catch(this.error);

      try {
        const status = await this.api.getVehicleStatus({
          force: options.force === true,
        });
        await this.applyStatus(status);
        await this.setAvailable();
        return status;
      } catch (error) {
        this.error("Failed to refresh vehicle data:", error);
        await this.setUnavailable(error.message || "Unable to refresh vehicle data");
        throw error;
      } finally {
        await this.setCapabilityValue("refreshing_status", false).catch(this.error);
        this._refreshPromise = null;
      }
    })();

    return this._refreshPromise;
  }

  async applyStatus(status) {
    await this.setCapabilityValue("measure_battery", status.batteryPercent).catch(
      this.error,
    );
    await this.setCapabilityValue("measure_range", status.rangeKm).catch(this.error);
    await this.setCapabilityValue("measure_odometer", status.odometerKm).catch(
      this.error,
    );
    await this.setCapabilityValue("measure_latitude", status.latitude).catch(
      this.error,
    );
    await this.setCapabilityValue("measure_longitude", status.longitude).catch(
      this.error,
    );
    await this.setCapabilityValue("onoff.climate", status.climateOn).catch(
      this.error,
    );
    await this.setCapabilityValue("onoff_charging", status.isCharging).catch(
      this.error,
    );
    await this.setCapabilityValue("charging_status", status.isCharging).catch(
      this.error,
    );
    await this.setCapabilityValue("connected_status", status.isConnected).catch(
      this.error,
    );

    if (typeof status.name === "string" && status.name.trim()) {
      await this.setName(status.name.trim()).catch(this.error);
    }
  }
}

module.exports = OpenCarWingsDevice;
