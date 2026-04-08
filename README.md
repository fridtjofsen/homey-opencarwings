# OpenCarWings for Homey

OpenCarWings is a standalone Homey app for legacy Nissan EVs that connect through an OpenCARWINGS-compatible REST server.

This app is intentionally separate from `com.nissan.connect` so legacy and community-hosted setups can evolve independently.

## Who this app is for

- Owners of older Nissan EVs such as early LEAF generations
- Users with access to an OpenCARWINGS-compatible account or server
- Users running a private server for a modified TCU setup

## Who should use the other app instead

- Owners of newer Nissan Connect vehicles already supported by `com.nissan.connect`
- Anyone without access to an OpenCARWINGS-compatible REST server

## What v0.0.1 includes

- Pairing with server URL, username, and password
- Vehicle discovery from the REST API
- Battery percentage
- Estimated range
- Charging cable connected state
- Charging state
- Odometer
- Last known location when available
- Climate start and stop
- Charge start
- Flow cards for refresh, climate, and charge start

## Important notes

- REST API only in v0.0.1
- Public and private servers are supported when they expose an OpenCARWINGS-compatible REST API
- TCU-specific behavior stays on the server side; the Homey app does not talk directly to the TCU
- This release is best effort until tested with real vehicles

## Pairing requirements

You need all of the following:

- An OpenCARWINGS-compatible server URL
- A username
- A password

Example server URLs:

- `https://opencarwings.viaaq.eu`
- `https://your-private-server.example.com`
- `http://192.168.1.10:8000`
- `https://ocw.j7.no`

## Development notes

This first version is based on:

- the Homey structure from `homey-nissan-leaf`
  - https://github.com/maccyber/homey-nissan-leaf
- the REST flow used in `ha_opencarwings`
  - https://github.com/czapeczek/ha_opencarwings
- the API surface exposed by `opencarwings`
  - https://github.com/developerfromjokela/opencarwings

## Disclaimer

This is an unofficial community app. It is not affiliated with Nissan. Use it at your own risk.
