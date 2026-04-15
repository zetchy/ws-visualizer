import React, { useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Line, Html, Edges } from '@react-three/drei';
import * as THREE from 'three';
// Minimal UI replacements (no external dependencies)

const Card = ({ children }) => (
  <div style={{ border: "1px solid #ccc", borderRadius: "12px", padding: "12px", background: "#fff" }}>
    {children}
  </div>
);


const CardHeader = ({ children }) => <div style={{ marginBottom: "8px" }}>{children}</div>;
const CardTitle = ({ children }) => <h3>{children}</h3>;
const CardContent = ({ children }) => <div>{children}</div>;

const Switch = ({ checked, onCheckedChange }) => (
  <input
    type="checkbox"
    checked={checked}
    onChange={(e) => onCheckedChange(e.target.checked)}
  />
);

const Slider = ({ value, min, max, step, onValueChange }) => (
  <input
    type="range"
    min={min}
    max={max}
    step={step}
    value={value[0]}
    onChange={(e) => onValueChange([parseFloat(e.target.value)])}
  />
);

const Badge = ({ children }) => (
  <span style={{ padding: "2px 6px", border: "1px solid #aaa", borderRadius: "6px" }}>
    {children}
  </span>
);

// Replace Select with simple dropdown
const Select = ({ value, onValueChange, children }) => (
  <select value={value} onChange={(e) => onValueChange(e.target.value)}>
    {children}
  </select>
);

const SelectItem = ({ value, children }) => (
  <option value={value}>{children}</option>
);

const SelectContent = ({ children }) => <>{children}</>;
const SelectTrigger = ({ children }) => <>{children}</>;
const SelectValue = () => null;

const reciprocalMap = {
  sc: 'sc',
  bcc: 'fcc',
  fcc: 'bcc',
};


function fracToCartesian(frac, a1, a2, a3) {
  const [u, v, w] = frac;
  return new THREE.Vector3()
    .addScaledVector(a1, u)
    .addScaledVector(a2, v)
    .addScaledVector(a3, w);
}

function getLatticeBasis(type, a = 1) {
  if (type === 'sc') {
    return {
      a1: new THREE.Vector3(a, 0, 0),
      a2: new THREE.Vector3(0, a, 0),
      a3: new THREE.Vector3(0, 0, a),
      basis: [[0, 0, 0]],
      label: 'Simple Cubic',
      wsName: 'Cube',
    };
  }

  if (type === 'bcc') {
    return {
      a1: new THREE.Vector3(a, 0, 0),
      a2: new THREE.Vector3(0, a, 0),
      a3: new THREE.Vector3(0, 0, a),
      basis: [
        [0, 0, 0],
        [0.5, 0.5, 0.5],
      ],
      label: 'Body-Centered Cubic',
      wsName: 'Truncated Octahedron',
    };
  }

  return {
    a1: new THREE.Vector3(a, 0, 0),
    a2: new THREE.Vector3(0, a, 0),
    a3: new THREE.Vector3(0, 0, a),
    basis: [
      [0, 0, 0],
      [0, 0.5, 0.5],
      [0.5, 0, 0.5],
      [0.5, 0.5, 0],
    ],
    label: 'Face-Centered Cubic',
    wsName: 'Rhombic Dodecahedron',
  };
}

function getReciprocalPrimitive(type, scale = 1.8) {
  const g = scale;
  if (type === 'sc') {
    return {
      a1: new THREE.Vector3(g, 0, 0),
      a2: new THREE.Vector3(0, g, 0),
      a3: new THREE.Vector3(0, 0, g),
      basis: [[0, 0, 0]],
      label: 'SC reciprocal lattice',
      wsName: 'First Brillouin zone: Cube',
    };
  }

  if (type === 'bcc') {
    return {
      a1: new THREE.Vector3(0, g / 2, g / 2),
      a2: new THREE.Vector3(g / 2, 0, g / 2),
      a3: new THREE.Vector3(g / 2, g / 2, 0),
      basis: [[0, 0, 0]],
      label: 'FCC reciprocal lattice',
      wsName: 'First Brillouin zone: Rhombic Dodecahedron',
    };
  }

  return {
    a1: new THREE.Vector3(-g / 2, g / 2, g / 2),
    a2: new THREE.Vector3(g / 2, -g / 2, g / 2),
    a3: new THREE.Vector3(g / 2, g / 2, -g / 2),
    basis: [[0, 0, 0]],
    label: 'BCC reciprocal lattice',
    wsName: 'First Brillouin zone: Truncated Octahedron',
  };
}

function generatePoints({ a1, a2, a3, basis }, range = 1) {
  const pts = [];
  for (let i = -range; i <= range; i++) {
    for (let j = -range; j <= range; j++) {
      for (let k = -range; k <= range; k++) {
        for (const b of basis) {
          const p = fracToCartesian(b, a1, a2, a3)
            .addScaledVector(a1, i)
            .addScaledVector(a2, j)
            .addScaledVector(a3, k);
          pts.push(p);
        }
      }
    }
  }
  return pts;
}

function unitCellCorners(a1, a2, a3) {
  return [
    new THREE.Vector3(0, 0, 0),
    a1.clone(),
    a2.clone(),
    a3.clone(),
    a1.clone().add(a2),
    a1.clone().add(a3),
    a2.clone().add(a3),
    a1.clone().add(a2).add(a3),
  ];
}

function cellEdges(corners) {
  const idx = [
    [0, 1], [0, 2], [0, 3],
    [1, 4], [1, 5],
    [2, 4], [2, 6],
    [3, 5], [3, 6],
    [4, 7], [5, 7], [6, 7],
  ];
  return idx.map(([i, j]) => [corners[i], corners[j]]);
}

function makePolyGeometry(vertices, faces) {
  const geom = new THREE.BufferGeometry();
  const positions = [];
  for (const face of faces) {
    for (let i = 1; i < face.length - 1; i++) {
      const v0 = vertices[face[0]];
      const v1 = vertices[face[i]];
      const v2 = vertices[face[i + 1]];
      positions.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z);
    }
  }
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

function getWignerSeitzPoly(type, scale = 1) {
  if (type === 'sc') {
    const s = 0.5 * scale;
    const vertices = [
      [-s, -s, -s], [s, -s, -s], [s, s, -s], [-s, s, -s],
      [-s, -s, s], [s, -s, s], [s, s, s], [-s, s, s],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const faces = [
      [0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4],
      [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7],
    ];
    return { vertices, faces };
  }

  if (type === 'bcc') {
    const s = 0.5 * scale;
    const vertices = [
      [0, s, scale], [0, -s, scale], [s, scale, 0], [-s, scale, 0],
      [scale, 0, s], [scale, 0, -s], [0, s, -scale], [0, -s, -scale],
      [s, -scale, 0], [-s, -scale, 0], [-scale, 0, s], [-scale, 0, -s],
      [s, 0, scale], [-s, 0, scale], [scale, s, 0], [scale, -s, 0],
      [s, 0, -scale], [-s, 0, -scale], [-scale, s, 0], [-scale, -s, 0],
      [0, scale, s], [0, scale, -s], [0, -scale, s], [0, -scale, -s],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z));

    const faces = [
      [12, 0, 20, 2, 14, 4],
      [4, 15, 8, 22, 1, 12],
      [2, 20, 3, 18, 10, 13, 1, 22, 8, 15, 5, 14],
      [0, 13, 10, 18, 3, 20],
      [4, 14, 5, 16, 7, 23, 8, 15],
      [6, 17, 11, 18, 3, 21],
      [5, 16, 6, 21, 2, 14],
      [10, 19, 9, 22, 1, 13],
      [7, 23, 9, 19, 11, 17],
      [6, 17, 7, 16],
      [0, 12, 1, 13],
      [9, 23, 8, 22],
      [11, 19, 10, 18],
      [3, 21, 6, 16, 5, 14, 2, 20],
    ];

    return { vertices, faces };
  }

  const a = 1.0 * scale;
  const b = 0.5 * scale;
  const vertices = [
    [a, 0, 0], [-a, 0, 0], [0, a, 0], [0, -a, 0], [0, 0, a], [0, 0, -a],
    [b, b, b], [b, b, -b], [b, -b, b], [b, -b, -b],
    [-b, b, b], [-b, b, -b], [-b, -b, b], [-b, -b, -b],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z));

  const faces = [
    [0, 6, 2, 7], [0, 8, 4, 6], [0, 7, 5, 9], [0, 9, 3, 8],
    [1, 10, 4, 12], [1, 13, 5, 11], [1, 11, 2, 10], [1, 12, 3, 13],
    [4, 10, 2, 6], [4, 8, 3, 12], [5, 7, 2, 11], [5, 13, 3, 9],
  ];

  return { vertices, faces };
}

function Axes({ length = 2.6, mode}) {
  const labels = mode ==="reciprocal"
  ?[<>k<sub>x</sub></>,<>k<sub>y</sub></>,<>k<sub>z</sub></>]
  :["x","y","z"];
  return (
    <group>
      <Line points={[[0, 0, 0], [length, 0, 0]]} color="red" lineWidth={2} />
      <Line points={[[0, 0, 0], [0, length, 0]]} color="green" lineWidth={2} />
      <Line points={[[0, 0, 0], [0, 0, length]]} color="blue" lineWidth={2} />
      <Html position={[length + 0.1, 0, 0]} >{labels[0]}</Html>
      <Html position={[0, length + 0.1, 0]} >{labels[1]}</Html>
      <Html position={[0, 0, length + 0.1]} >{labels[2]}</Html>
    </group>
  );
}

function LatticePoints({ points, size = 0.1, highlightOrigin = true }) {
  return (
    <group>
      {points.map((p, i) => {
        const isOrigin = p.length() < 1e-8;
        return (
          <mesh key={i} position={[p.x, p.y, p.z]}>
            <sphereGeometry args={[isOrigin && highlightOrigin ? size * 1.5 : size, 20, 20]} />
            <meshStandardMaterial color={isOrigin ? '#111827' : '#64748b'} />
          </mesh>
        );
      })}
    </group>
  );
}

function CellFrame({ a1, a2, a3 }) {
  const corners = useMemo(() => unitCellCorners(a1, a2, a3), [a1, a2, a3]);
  const edges = useMemo(() => cellEdges(corners), [corners]);
  return (
    <group>
      {edges.map((edge, i) => (
        <Line key={i} points={edge} color="#1d4ed8" lineWidth={1.5} />
      ))}
    </group>
  );
}

function BasisAtoms({ a1, a2, a3, basis }) {
  return (
    <group>
      {basis.map((b, i) => {
        const p = fracToCartesian(b, a1, a2, a3);
        return (
          <mesh key={i} position={[p.x, p.y, p.z]}>
            <sphereGeometry args={[0.09, 24, 24]} />
            <meshStandardMaterial color="#f59e0b" />
          </mesh>
        );
      })}
    </group>
  );
}

function WignerSeitzCell({ type, scale = 1, opacity = 0.32, showEdges = true }) {
  const geom = useMemo(() => {
    const { vertices, faces } = getWignerSeitzPoly(type, scale);
    return makePolyGeometry(vertices, faces);
  }, [type, scale]);

  return (
    <mesh geometry={geom}>
      <meshStandardMaterial color="#22c55e" transparent opacity={opacity} side={THREE.DoubleSide} />
      {showEdges ? <Edges scale={1.001} color="#166534" transparent opacity={opacity} /> : null}
    </mesh>
  );
}

function Scene({ mode, latticeType, pointRange, opacity, showCellFrame, showBasis }) {
  const data = useMemo(() => {
    return mode === "direct"
      ? getLatticeBasis(latticeType, 1)
      : getReciprocalPrimitive(latticeType, 1.65);
  }, [mode, latticeType]);
  
  const labels = mode == "direct"
  ?[<>a<sub>1</sub></>,<>a<sub>2</sub></>,<>a<sub>3</sub></>]
  :[<>b<sub>1</sub></>,<>b<sub>2</sub></>,<>b<sub>3</sub></>];
  const colors = mode == "direct"
  ?["red","green","blue"]
  :["cyan","magenta","yellow"];
  const points = useMemo(() => generatePoints(data, pointRange), [data, pointRange]);
  const wsType = mode === 'direct' ? latticeType : reciprocalMap[latticeType];
  const wsScale = mode === 'direct' ? 1 : 1.1;
  <Html position={[0, 0, 0]}>
  <div style={{ fontWeight: "bold" }}>Γ</div>

  </Html>
  
  return (
    <>
      <color attach="background" args={["#f8fafc"]} />
      <ambientLight intensity={0.85} />
      <directionalLight position={[3, 4, 5]} intensity={1.1} />
      <directionalLight position={[-4, -3, -2]} intensity={0.45} />
      <Axes mode={mode}/>
      <Line points={[[0,0,0],[data.a1.x],[data.a1.y],[data.a1.z]]}
            color={colors[0]}
            lineWidth={2}/>
        <Html position={[data.a1.x, data.a1.y, data.a1.z]}>
          <div>{labels[0]}</div>
        </Html>
      <Line points={[[0,0,0],[data.a2.x],[data.a2.y],[data.a2.z]]}
            color={colors[1]}
            lineWidth={2}/>
        <Html position={[data.a2.x, data.a2.y, data.a2.z]}>
          <div>{labels[1]}</div>
        </Html>
      <Line points={[[0,0,0],[data.a3.x],[data.a3.y],[data.a3.z]]}
            color={colors[2]}
            linewidth={2}/>
        <Html position={[data.a3.x, data.a3.y, data.a3.z]}>
          <div>{labels[2]}</div>
        </Html>
      <LatticePoints points={points} />
      
      {mode === 'direct' && showBasis ? <BasisAtoms a1={data.a1} a2={data.a2} a3={data.a3} basis={data.basis} /> : null}
      {showCellFrame ? <CellFrame a1={data.a1} a2={data.a2} a3={data.a3} /> : null}
      <WignerSeitzCell type={wsType} scale={wsScale} opacity={opacity} />
      <OrbitControls enablePan enableZoom enableRotate />
    </>
  );
}

export default function ReciprocalWignerSeitzVisualizer() {
  const [latticeType, setLatticeType] = useState('sc');
  const [mode, setMode] = useState('direct');
  const [pointRange, setPointRange] = useState(1);
  const [opacity, setOpacity] = useState(0.32);
  const [showCellFrame, setShowCellFrame] = useState(true);
  const [showBasis, setShowBasis] = useState(true);

  const direct = getLatticeBasis(latticeType, 1);
  const reciprocal = getReciprocalPrimitive(latticeType, 1.65);

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-6">
      <div className="mx-auto grid max-w-7xl gap-4 lg:grid-cols-[340px_1fr]">
        <Card className="rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl">Crystal Lattice and Wigner–Seitz Visualizer</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5 text-sm">
            <div className="space-y-2">
              <div className="font-medium">Lattice family</div>
              <Select value={latticeType} onValueChange={setLatticeType}>
              <SelectItem value="sc">Simple cubic</SelectItem>
    <SelectItem value="bcc">Body-centered cubic</SelectItem>
    <SelectItem value="fcc">Face-centered cubic</SelectItem>
</Select>
            </div>
            <div className="space-y-2">
              <div className="font-medium">Space shown</div>
              <div className="flex items-center gap-3">
                <button
                  className={`rounded-xl px-3 py-2 text-sm ${mode === 'direct' ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-700'}`}
                  onClick={() => setMode('direct')}
                >
                  Direct lattice
                </button>
                <button
                  className={`rounded-xl px-3 py-2 text-sm ${mode === 'reciprocal' ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-700'}`}
                  onClick={() => setMode('reciprocal')}
                >
                  Reciprocal lattice
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-medium">Neighbor range</span>
                <Badge variant="secondary">{pointRange}</Badge>
              </div>
              <Slider value={[pointRange]} min={1} max={2} step={1} onValueChange={(v) => setPointRange(v[0])} />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-medium">Wigner-Seitz Cell Opacity</span>
                <Badge variant="secondary">{opacity.toFixed(2)}</Badge>
              </div>
              <Slider value={[opacity]} min={0.0} max={0.8} step={0.02} onValueChange={(v) => setOpacity(v[0])} />
            </div>

            <div className="flex items-center justify-between rounded-xl border bg-white p-3">
              <span>Show conventional cell frame</span>
              <Switch checked={showCellFrame} onCheckedChange={setShowCellFrame} />
            </div>

            <div className="flex items-center justify-between rounded-xl border bg-white p-3">
              <span>Show basis atoms in direct lattice</span>
              <Switch checked={showBasis} onCheckedChange={setShowBasis} />
            </div>

            <div className="rounded-2xl border bg-slate-100 p-4 space-y-2">
              <div className="font-semibold">Current interpretation</div>
              <div><span className="font-medium">Direct:</span> {direct.label}</div>
              <div><span className="font-medium">Direct Wigner–Seitz cell:</span> {direct.wsName}</div>
              <div><span className="font-medium">Reciprocal:</span> {reciprocal.label}</div>
              <div><span className="font-medium">Reciprocal Wigner–Seitz cell:</span> {reciprocal.wsName}</div>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs leading-5 text-slate-700">
              This prototype is focused on cubic lattices. In reciprocal mode, the green polyhedron is the first Brillouin zone, which is the Wigner–Seitz cell of the reciprocal lattice.
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardContent className="p-0">
            <div className="h-[78vh] w-full rounded-2xl overflow-hidden">
              <Canvas camera={{ position: [3.8, 3.6, 4.2], fov: 46 }}>
                <Scene
                  mode={mode}
                  latticeType={latticeType}
                  pointRange={pointRange}
                  opacity={opacity}
                  showCellFrame={showCellFrame}
                  showBasis={showBasis}
                />
              </Canvas>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
