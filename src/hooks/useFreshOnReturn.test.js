import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { useFreshOnReturn } from "./useFreshOnReturn";
import { authAPI } from "../utils/api";

jest.mock("../utils/api", () => ({ authAPI: { me: jest.fn() } }));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let now, root, refresh;
const Probe = ({ id }) => { useFreshOnReturn(id, refresh); return null; };
const comeBack = () => act(async () => { window.dispatchEvent(new Event("focus")); });

beforeEach(async () => {
  now = 1000000;
  jest.spyOn(Date, "now").mockImplementation(() => now);
  refresh = jest.fn();
  authAPI.me.mockReset().mockResolvedValue({ id: 1 });
  document.body.innerHTML = "<div id='r'></div><input id='box'>";
  root = createRoot(document.getElementById("r"));
  await act(async () => { root.render(<Probe id={1} />); });
});
afterEach(async () => { await act(async () => { root.unmount(); }); jest.restoreAllMocks(); });

test("coming back after a while asks again, at most once a minute", async () => {
  await comeBack();
  expect(refresh).toHaveBeenCalledTimes(0);
  now += 61000;
  await comeBack();
  await comeBack();
  expect(refresh).toHaveBeenCalledTimes(1);
});

test("offline keeps what's on screen and tries again later", async () => {
  now += 61000;
  authAPI.me.mockRejectedValueOnce(new Error("offline"));
  await comeBack();
  expect(refresh).toHaveBeenCalledTimes(0);
  await act(async () => { window.dispatchEvent(new Event("online")); });
  expect(refresh).toHaveBeenCalledTimes(1);
});

test("never refreshes while typing", async () => {
  now += 61000;
  document.getElementById("box").focus();
  await comeBack();
  expect(refresh).toHaveBeenCalledTimes(0);
  document.getElementById("box").blur();
  await comeBack();
  expect(refresh).toHaveBeenCalledTimes(1);
});
