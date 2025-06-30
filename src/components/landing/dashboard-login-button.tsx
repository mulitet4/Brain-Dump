import React from "react";
import { Button } from "../ui/button";
import Link from "next/link";

const DashboardLoginButton = (props) => {
  return (
    <Link href={props.href} className="no-underline">
      <Button
        className="rounded-2xl border border-foreground/30 bg-white/10 p-3 text-foreground backdrop-blur-xl hover:bg-white/15 md:p-5"
        {...props}
      >
        {props.children}
      </Button>
    </Link>
  );
};

export default DashboardLoginButton;
