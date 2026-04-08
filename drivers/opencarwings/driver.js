"use strict";

const Homey = require("homey");
const OpenCarWingsAPI = require("../../lib/OpenCarWingsAPI");

class OpenCarWingsDriver extends Homey.Driver {
  async onInit() {
    this.log("OpenCarWings driver has been initialized");
  }

  async onPair(session) {
    let credentials = null;
    let selectedDevices = [];

    session.setHandler("validate", async (data) => {
      const serverUrl = String(data.serverUrl || "").trim();
      const username = String(data.username || "").trim();
      const password = String(data.password || "").trim();
      const pollInterval = Number(data.pollInterval);

      if (!serverUrl) {
        throw new Error(this.homey.__("pair.validation_server"));
      }
      if (!username) {
        throw new Error(this.homey.__("pair.validation_username"));
      }
      if (!password) {
        throw new Error(this.homey.__("pair.validation_password"));
      }
      if (!Number.isFinite(pollInterval) || pollInterval <= 0) {
        throw new Error(this.homey.__("pair.validation_poll"));
      }

      const api = new OpenCarWingsAPI({
        baseUrl: serverUrl,
        username,
        password,
      });

      try {
        await api.authenticate();
        const vehicles = await api.listVehicles();

        if (!vehicles.length) {
          throw new Error(this.homey.__("pair.list_empty"));
        }

        credentials = {
          serverUrl: api.baseUrl,
          username,
          password,
          pollInterval,
          api,
        };

        return true;
      } catch (error) {
        this.error("Pair validation failed:", error);
        throw new Error(error.userMessage || this.homey.__("pair.validation_failed"));
      }
    });

    session.setHandler("list_devices", async () => {
      if (!credentials) {
        throw new Error(this.homey.__("pair.validation_failed"));
      }

      const vehicles = await credentials.api.listVehicles();
      selectedDevices = vehicles.map((vehicle) => ({
        name: vehicle.name,
        data: {
          id: vehicle.vin,
        },
        settings: {
          serverUrl: credentials.serverUrl,
          vin: vehicle.vin,
          pollInterval: credentials.pollInterval,
        },
        store: {
          username: credentials.username,
          password: credentials.password,
          serverUrl: credentials.serverUrl,
          vehicleSummary: vehicle.raw,
        },
      }));

      if (!selectedDevices.length) {
        throw new Error(this.homey.__("pair.list_empty"));
      }

      return selectedDevices;
    });

    session.setHandler("showView", async (viewId) => {
      if (viewId !== "add_devices" || !selectedDevices.length) {
        return;
      }

      session.emit("continue");
    });
  }
}

module.exports = OpenCarWingsDriver;
