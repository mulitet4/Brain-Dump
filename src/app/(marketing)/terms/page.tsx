"use client";

import { motion } from "framer-motion";

export default function Page() {
  return (
    <motion.div
      className="container py-20"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    >
      <div className="w-full my-16 text-center">
        <h1 className="text-3xl font-bold text-white">Terms</h1>
      </div>
      <div className="w-full text-center">
        <p>Terms &amp; conditions page</p>
      </div>
    </motion.div>
  );
}
