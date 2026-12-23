"use client";
import { useState } from "react";
import { Icon } from "./Icon";
import { useStore } from "@/lib/store";

/** 로그인한 뒤, 이 브라우저에만 있던 차트를 내 계정으로 옮길지 묻는다. 함께 쓰는 컴퓨터일 수 있어 저절로 옮기지 않는다. */
export function LocalCharts() {
  const { user, local, loading, loadError, importLocal, toast } = useStore();
  const [busy, setBusy] = useState(false);
  if (!user || loading || loadError || !local.length) return null;
  const move = async () => {
    setBusy(true);
    const { moved, error } = await importLocal();
    setBusy(false);
    toast(!error ? `차트 ${moved}개를 옮겼어요` : `${moved}개를 옮기고 멈췄어요. ${error === "full" ? "저장할 수 있는 양을 넘었어요" : "나머지는 이 브라우저에 그대로 있어요"}`);
  };
  return (
    <div className="note"><Icon name="info" size={20} />
      <span>로그인하기 전에 만든 차트 {local.length}개가 이 브라우저에 있어요.<br />
        <button className="btn" disabled={busy} onClick={move}>{busy ? "옮기는 중" : "내 계정으로 옮기기"}</button></span>
    </div>
  );
}
