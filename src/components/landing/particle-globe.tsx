"use client"

import { useRef, useMemo, useEffect, useState } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import { Points, PointMaterial } from "@react-three/drei"
import * as THREE from "three"

interface ParticleGlobeProps {
  particleCount?: number
  radius?: number
  className?: string
}

export default function ParticleGlobe({
  particleCount = 2000,
  radius = 1.5,
  className = "w-full h-screen",
}: ParticleGlobeProps) {
  return (
    <div className={className}>
      <Canvas camera={{ position: [0, 0, 5], fov: 60 }} style={{ background: "transparent" }}>
        <Globe particleCount={particleCount} radius={radius} />
      </Canvas>
    </div>
  )
}

function Globe({ particleCount, radius }: { particleCount: number; radius: number }) {
  const meshRef = useRef<THREE.Points>(null)
  const [scrollY, setScrollY] = useState(0)
  const { size } = useThree()

  // Generate particle positions in a more structured, grid-like pattern
  const positions = useMemo(() => {
    const positions = new Float32Array(particleCount * 3)

    // Create a more structured distribution that still has some randomness
    for (let i = 0; i < particleCount; i++) {
      // Use a more structured approach for position
      const theta = Math.random() * Math.PI * 2 // Azimuthal angle
      const phi = Math.acos(2 * Math.random() - 1) // Polar angle for uniform distribution

      // Add slight noise for variation
      const jitter = 0.1
      const noiseX = (Math.random() * 2 - 1) * jitter
      const noiseY = (Math.random() * 2 - 1) * jitter
      const noiseZ = (Math.random() * 2 - 1) * jitter

      // Convert to Cartesian coordinates with noise
      const x = radius * Math.sin(phi) * Math.cos(theta) + noiseX
      const y = radius * Math.sin(phi) * Math.sin(theta) + noiseY
      const z = radius * Math.cos(phi) + noiseZ

      positions[i * 3] = x
      positions[i * 3 + 1] = y
      positions[i * 3 + 2] = z
    }

    return positions
  }, [particleCount, radius])

  // Handle scroll events
  useEffect(() => {
    const handleScroll = () => {
      setScrollY(window.scrollY)
    }

    window.addEventListener("scroll", handleScroll, { passive: true })
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  // Animation loop - more subtle movement
  useFrame((state) => {
    if (meshRef.current) {
      // Slower, more subtle rotation
      const baseRotationSpeed = 0.001

      // Very subtle scroll influence
      const scrollMultiplier = 1 + scrollY * 0.0005
      const finalRotationSpeed = baseRotationSpeed * Math.min(scrollMultiplier, 2)

      // More controlled rotation
      meshRef.current.rotation.y += finalRotationSpeed

      // Almost no vertical movement
      meshRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.2) * 0.03
    }
  })

  return (
    <Points ref={meshRef} positions={positions}>
      <PointMaterial
        transparent
        color="#ffffff"
        size={0.01}
        sizeAttenuation={true}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        opacity={0.8}
      />
    </Points>
  )
}
