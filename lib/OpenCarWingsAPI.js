"use strict";

const axios = require("axios");

class OpenCarWingsAPI {
  constructor({ baseUrl, username, password, vin = null }) {
    this.baseUrl = this._normalizeBaseUrl(baseUrl);
    this.username = username;
    this.password = password;
    this.vin = vin;
    this.accessToken = null;
    this.refreshToken = null;
    this.client = axios.create({
      timeout: 30000,
      validateStatus: () => true,
    });
  }

  _normalizeBaseUrl(baseUrl) {
    const normalized = String(baseUrl || "").trim().replace(/\/+$/, "");

    if (!/^https?:\/\//i.test(normalized)) {
      return `https://${normalized}`;
    }

    return normalized;
  }

  _authHeaders() {
    return this.accessToken
      ? { Authorization: `Bearer ${this.accessToken}` }
      : {};
  }

  async authenticate() {
    let response;

    try {
      response = await this.client.post(`${this.baseUrl}/api/token/obtain/`, {
        username: this.username,
        password: this.password,
      });
    } catch (error) {
      error.userMessage =
        "Could not contact the OpenCARWINGS server. Check the server URL and try again.";
      throw error;
    }

    if (response.status !== 200 && response.status !== 201) {
      const error = new Error(`Authentication failed with status ${response.status}`);
      error.userMessage = "Could not sign in to the OpenCARWINGS server.";
      throw error;
    }

    this.accessToken = response.data && response.data.access;
    this.refreshToken = response.data && response.data.refresh;

    if (!this.accessToken) {
      const error = new Error("No access token received");
      error.userMessage = "The server did not return an access token.";
      throw error;
    }

    return response.data;
  }

  async refreshAuthentication() {
    if (!this.refreshToken) {
      return this.authenticate();
    }

    let response;

    try {
      response = await this.client.post(`${this.baseUrl}/api/token/refresh/`, {
        refresh: this.refreshToken,
      });
    } catch (error) {
      error.userMessage =
        "Could not contact the OpenCARWINGS server. Check the server URL and try again.";
      throw error;
    }

    if (response.status !== 200 && response.status !== 201) {
      return this.authenticate();
    }

    this.accessToken = response.data && response.data.access;
    return this.accessToken;
  }

  async request(method, path, options = {}) {
    try {
      if (!this.accessToken) {
        await this.authenticate();
      }
    } catch (error) {
      if (!error.userMessage) {
        error.userMessage =
          "Could not contact the OpenCARWINGS server. Check the server URL and try again.";
      }
      throw error;
    }

    let response;

    try {
      response = await this.client.request({
        method,
        url: `${this.baseUrl}${path.startsWith("/") ? path : `/${path}`}`,
        headers: {
          ...this._authHeaders(),
          ...(options.headers || {}),
        },
        params: options.params,
        data: options.data,
      });
    } catch (error) {
      error.userMessage =
        "Could not contact the OpenCARWINGS server. Check the server URL and try again.";
      throw error;
    }

    if (response.status === 401) {
      await this.refreshAuthentication();
      try {
        return await this.client.request({
          method,
          url: `${this.baseUrl}${path.startsWith("/") ? path : `/${path}`}`,
          headers: {
            ...this._authHeaders(),
            ...(options.headers || {}),
          },
          params: options.params,
          data: options.data,
        });
      } catch (error) {
        error.userMessage =
          "Could not contact the OpenCARWINGS server. Check the server URL and try again.";
        throw error;
      }
    }

    return response;
  }

  async listVehicles() {
    const response = await this.request("GET", "/api/car/");

    if (response.status !== 200 || !Array.isArray(response.data)) {
      const error = new Error(`Vehicle list failed with status ${response.status}`);
      error.userMessage = "Could not load vehicles from the OpenCARWINGS server.";
      throw error;
    }

    return response.data
      .filter((vehicle) => vehicle && vehicle.vin)
      .map((vehicle) => ({
        vin: String(vehicle.vin),
        name:
          vehicle.nickname ||
          vehicle.model_name ||
          `OpenCarWings ${String(vehicle.vin).slice(-6)}`,
        raw: vehicle,
      }));
  }

  async getVehicleDetail(vin = this.vin) {
    if (!vin) {
      const error = new Error("VIN is missing");
      error.userMessage = "The selected vehicle is missing a VIN.";
      throw error;
    }

    const response = await this.request("GET", `/api/car/${vin}/`);

    if (response.status !== 200 || !response.data || typeof response.data !== "object") {
      const error = new Error(`Vehicle detail failed with status ${response.status}`);
      error.userMessage = "Could not load detailed vehicle data from the server.";
      throw error;
    }

    return response.data;
  }

  async requestRefresh(vin = this.vin) {
    return this.sendCommand(vin, 1);
  }

  async startCharging(vin = this.vin) {
    return this.sendCommand(vin, 2);
  }

  async startClimateControl(vin = this.vin) {
    return this.sendCommand(vin, 3);
  }

  async stopClimateControl(vin = this.vin) {
    return this.sendCommand(vin, 4);
  }

  async sendCommand(vin, commandType) {
    if (!vin) {
      const error = new Error("VIN is missing");
      error.userMessage = "The selected vehicle is missing a VIN.";
      throw error;
    }

    const response = await this.request("POST", `/api/command/${vin}/`, {
      data: {
        vin,
        command_type: commandType,
      },
    });

    if (response.status !== 200 && response.status !== 201 && response.status !== 202) {
      const error = new Error(`Command ${commandType} failed with status ${response.status}`);
      error.userMessage = "The server rejected the vehicle command.";
      throw error;
    }

    return response.data;
  }

  async getVehicleStatus(options = {}) {
    if (options.force) {
      try {
        await this.requestRefresh();
      } catch (error) {
        // Best effort only. Some servers are slower or disable explicit refresh.
      }
    }

    const detail = await this.getVehicleDetail();
    const ev = detail.ev_info || {};
    const location = this._pickLocation(detail);

    return {
      name: detail.nickname || detail.model_name || null,
      batteryPercent: this._toNumber(ev.soc ?? ev.soc_display),
      rangeKm: this._toNumber(ev.range_acoff ?? ev.range_acon),
      odometerKm: this._toNumber(detail.odometer),
      isConnected: Boolean(ev.plugged_in),
      isCharging: Boolean(ev.charging),
      climateOn: Boolean(ev.ac_status),
      latitude: location.lat,
      longitude: location.lon,
      raw: detail,
    };
  }

  _pickLocation(detail) {
    const candidates = [detail.last_location, detail.location, detail.ev_info && detail.ev_info.last_location];

    for (const candidate of candidates) {
      const normalized = this._normalizeLocation(candidate);
      if (normalized) {
        return normalized;
      }
    }

    return { lat: null, lon: null };
  }

  _normalizeLocation(candidate) {
    const location = Array.isArray(candidate) ? candidate[0] : candidate;
    if (!location || typeof location !== "object") {
      return null;
    }

    const lat = this._toNumber(location.lat ?? location.latitude);
    const lon = this._toNumber(location.lon ?? location.longitude);

    if (lat === null || lon === null) {
      return null;
    }

    return { lat, lon };
  }

  _toNumber(value) {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    const normalized = typeof value === "string" ? value.replace(",", ".") : value;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }
}

module.exports = OpenCarWingsAPI;
