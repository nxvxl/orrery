# Maestro smoke flow

Prerequisites:

1. Build and install a development/preview build (`com.orrery.mobile`) on a simulator,
   emulator, or device. Expo Go uses a different app id and is not targeted by these
   flows.
2. Start the API and PostgreSQL (`make db-up && make api`) and make sure the test user
   already exists (register it once or adjust the flow).
3. Provide the flow environment variables:

```bash
export TEST_SERVER_URL=http://192.168.1.20:8080
export TEST_USERNAME=demo_user
export TEST_PASSWORD='correct horse battery'
maestro test .maestro/smoke.yaml
```

The smoke flow:

- opens Server connection from the auth icon and saves the test server
- signs in and asserts the Overview shell
- opens the floating Add transaction screen and dismisses it
- opens More, then Categories and Space settings screens

Extend these flows for transactions, sharing, and asset purchases once a test
fixture account/space exists. Maestro tags are intentionally text- and
testID-based (`floating-add-button`, `sign-in-*`, `server-*`,
`transaction-*`).
