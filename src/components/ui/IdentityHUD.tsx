import Image from "next/image";
import { memo } from "react";

export const IdentityHUD = memo(function IdentityHUD() {
  return (
    <div className="simulation-brand">
      <Image src="/brand-logo.png" alt="" width={44} height={44} priority />
      <h1>
        Black Hole <span>Simulation</span>
      </h1>
    </div>
  );
});
