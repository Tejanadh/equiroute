import assert from "node:assert/strict";
import test from "node:test";
import { PUBLIC_MAINNET_RPC, browserUsesRpcProxy, rpcMethodAllowed } from "../lib/browser-rpc.ts";

test("the browser proxies the public mainnet endpoint and rejects other RPC methods", () => {
  assert.equal(browserUsesRpcProxy(undefined), true);
  assert.equal(browserUsesRpcProxy(""), true);
  assert.equal(browserUsesRpcProxy(PUBLIC_MAINNET_RPC), true);
  assert.equal(browserUsesRpcProxy("https://rpc.example.test"), false);
  assert.equal(rpcMethodAllowed("getLatestBlockhash"), true);
  assert.equal(rpcMethodAllowed("getSignatureStatuses"), true);
  assert.equal(rpcMethodAllowed("getTransaction"), true);
  assert.equal(rpcMethodAllowed("sendTransaction"), true);
  assert.equal(rpcMethodAllowed("getAccountInfo"), false);
  assert.equal(rpcMethodAllowed("requestAirdrop"), false);
});
