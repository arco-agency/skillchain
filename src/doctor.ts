import { pathExists } from "./fsutil.js";
import { resolveTargetPath, TARGETS, type TargetName } from "./install/targets.js";

export interface DoctorItem {
  name: string;
  ok: boolean;
  detail: string;
}

export function runDoctor(): DoctorItem[] {
  const items: DoctorItem[] = [];
  const major = Number.parseInt(process.versions.node.split(".")[0] ?? "0", 10);
  items.push({ name: "node>=20", ok: major >= 20, detail: `node ${process.version}` });

  for (const target of Object.keys(TARGETS) as TargetName[]) {
    const path = resolveTargetPath(target);
    items.push({ name: `target:${target}`, ok: true, detail: pathExists(path) ? path : `${path} (not created yet)` });
  }

  return items;
}