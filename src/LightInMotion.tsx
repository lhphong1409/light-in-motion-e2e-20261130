/*
MIT License

Copyright (c) 2026 Genation

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

import { zColor } from "@remotion/zod-types";
import { useId } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";

export const lightInMotionSchema = z.object({
	title: z.string().min(1).max(44).describe("Heading displayed above the grid"),
	accent: zColor().describe("Color of the illuminated figure and motion trace"),
	travelRange: z
		.number()
		.int()
		.min(50)
		.max(130)
		.describe("Horizontal travel as a percentage"),
	showTrail: z.boolean().describe("Display the figure's recent positions"),
});

type Point = { x: number; y: number };
type Limb = { base: Point; joint: Point; tip: Point; end: Point };
type Pose = {
	hip: Point;
	neck: Point;
	head: Point;
	tilt: number;
	leftArm: Limb;
	rightArm: Limb;
	leftLeg: Limb;
	rightLeg: Limb;
};

const STAGE = { x: 56, y: 146, width: 1168, height: 468 };
const ORIGIN = 640;
const BASELINE = 558;
const AXIS_MARKS = [-512, -384, -256, -128, 0, 128, 256, 384, 512];
const MONO = '"Cascadia Mono", "SFMono-Regular", Consolas, monospace';

const point = (x: number, y: number): Point => ({ x, y });
const offset = (base: Point, x: number, y: number): Point =>
	point(base.x + x, base.y + y);
const coord = ({ x, y }: Point): string => `${x.toFixed(2)} ${y.toFixed(2)}`;
const line = (...points: Point[]): string =>
	`M ${points.map(coord).join(" L ")}`;

const poseAt = (frame: number, duration: number, travelRange: number): Pose => {
	const phase = (frame / duration) * Math.PI * 2;
	const stride = Math.sin(phase * 3);
	const counter = Math.cos(phase * 3);
	const lean = 26 * Math.cos(phase) + 8 * counter;

	const hip = point(
		ORIGIN +
			(travelRange / 100) * (238 * Math.sin(phase) + 33 * Math.sin(2 * phase)),
		432 - 13 * Math.sin(2 * phase + 0.6) - 9 * counter * counter,
	);
	const neck = offset(hip, lean, -102);
	const head = offset(neck, lean * 0.17, -35);
	const leftShoulder = offset(neck, -35, 12 - 7 * stride);
	const rightShoulder = offset(neck, 35, 12 + 7 * stride);
	const leftHip = offset(hip, -24, -1);
	const rightHip = offset(hip, 24, 1);

	const leftWrist = offset(leftShoulder, -62 + 21 * counter, 61 + 70 * stride);
	const rightWrist = offset(rightShoulder, 67 + 20 * counter, 49 - 69 * stride);
	const leftAnkle = point(
		hip.x - 49 + 40 * counter,
		BASELINE - 13 - 41 * Math.max(0, stride),
	);
	const rightAnkle = point(
		hip.x + 51 - 38 * counter,
		BASELINE - 13 - 41 * Math.max(0, -stride),
	);

	return {
		hip,
		neck,
		head,
		tilt: lean * 0.45,
		leftArm: {
			base: leftShoulder,
			joint: offset(leftShoulder, -54, 39 + 28 * stride),
			tip: leftWrist,
			end: offset(leftWrist, -9 + 5 * stride, 12 + 6 * stride),
		},
		rightArm: {
			base: rightShoulder,
			joint: offset(rightShoulder, 49, 38 - 25 * stride),
			tip: rightWrist,
			end: offset(rightWrist, 12, 13 - 7 * stride),
		},
		leftLeg: {
			base: leftHip,
			joint: point(
				(leftHip.x + leftAnkle.x) / 2 - 14 - 12 * stride,
				(leftHip.y + leftAnkle.y) / 2,
			),
			tip: leftAnkle,
			end: offset(leftAnkle, -19, 10),
		},
		rightLeg: {
			base: rightHip,
			joint: point(
				(rightHip.x + rightAnkle.x) / 2 + 16 - 10 * stride,
				(rightHip.y + rightAnkle.y) / 2,
			),
			tip: rightAnkle,
			end: offset(rightAnkle, 20, 10),
		},
	};
};

const limbPath = (limb: Limb): string =>
	line(limb.base, limb.joint, limb.tip, limb.end);

const torsoPath = ({
	hip,
	neck,
	leftArm,
	rightArm,
	leftLeg,
	rightLeg,
}: Pose): string => {
	const waist = offset(hip, neck.x < hip.x ? -4 : 4, -22);
	return [
		"M",
		coord(offset(neck, -11, -5)),
		"Q",
		coord(offset(leftArm.base, 7, -7)),
		coord(leftArm.base),
		"Q",
		coord(offset(waist, -23, -19)),
		coord(leftLeg.base),
		"Q",
		coord(offset(hip, 0, 23)),
		coord(rightLeg.base),
		"Q",
		coord(offset(waist, 23, -19)),
		coord(rightArm.base),
		"Q",
		coord(offset(rightArm.base, -7, -7)),
		coord(offset(neck, 11, -5)),
		"Z",
	].join(" ");
};

const Outline = ({ pose, accent }: { pose: Pose; accent: string }) => (
	<g
		fill="none"
		stroke={accent}
		strokeWidth={1.45}
		strokeLinecap="round"
		strokeLinejoin="round"
	>
		<ellipse
			cx={pose.head.x}
			cy={pose.head.y}
			rx={22}
			ry={29}
			transform={`rotate(${pose.tilt} ${pose.head.x} ${pose.head.y})`}
		/>
		<path d={line(offset(pose.head, 0, 25), pose.neck)} />
		<path d={torsoPath(pose)} />
		<path d={limbPath(pose.leftArm)} />
		<path d={limbPath(pose.rightArm)} />
		<path d={limbPath(pose.leftLeg)} />
		<path d={limbPath(pose.rightLeg)} />
	</g>
);

const LimbLight = ({
	limb,
	width,
	accent,
}: {
	limb: Limb;
	width: number;
	accent: string;
}) => (
	<g fill="none" strokeLinecap="round" strokeLinejoin="round">
		<path
			d={limbPath(limb)}
			stroke={accent}
			strokeWidth={width + 3}
			strokeOpacity={0.8}
		/>
		<path d={limbPath(limb)} stroke="#153236" strokeWidth={width} />
		<path
			d={line(limb.base, limb.joint, limb.tip)}
			stroke={accent}
			strokeWidth={width - 5}
			strokeOpacity={0.59}
		/>
		<path
			d={line(limb.base, limb.joint, limb.tip, limb.end)}
			stroke="#edfff8"
			strokeWidth={2}
			strokeOpacity={0.84}
		/>
		<circle cx={limb.joint.x} cy={limb.joint.y} r={3.3} fill="#eafff7" />
	</g>
);

const Figure = ({
	pose,
	accent,
	id,
}: {
	pose: Pose;
	accent: string;
	id: string;
}) => {
	const { hip, neck, head, tilt, leftArm, rightArm, leftLeg, rightLeg } = pose;
	const sternum = offset(neck, (hip.x - neck.x) * 0.3, 34);
	return (
		<>
			<g filter={`url(#${id}-glow)`} opacity={0.58}>
				<g
					stroke={accent}
					strokeWidth={18}
					strokeLinecap="round"
					strokeLinejoin="round"
					fill="none"
				>
					<path d={limbPath(leftArm)} />
					<path d={limbPath(rightArm)} />
					<path d={limbPath(leftLeg)} />
					<path d={limbPath(rightLeg)} />
					<path d={torsoPath(pose)} fill={accent} />
					<ellipse cx={head.x} cy={head.y} rx={23} ry={29} fill={accent} />
				</g>
			</g>
			<LimbLight limb={leftLeg} width={17} accent={accent} />
			<LimbLight limb={rightLeg} width={17} accent={accent} />
			<LimbLight limb={leftArm} width={13} accent={accent} />
			<LimbLight limb={rightArm} width={13} accent={accent} />
			<path
				d={line(offset(head, 0, 22), offset(neck, 0, 10))}
				stroke={accent}
				strokeWidth={14}
				strokeLinecap="round"
			/>
			<path
				d={torsoPath(pose)}
				fill={`url(#${id}-body)`}
				stroke={accent}
				strokeWidth={2.4}
				strokeLinejoin="round"
			/>
			<path
				d={line(
					offset(leftArm.base, 5, 0),
					sternum,
					offset(rightArm.base, -5, 0),
				)}
				fill="none"
				stroke="#eafff7"
				strokeOpacity={0.58}
				strokeWidth={1.5}
			/>
			<path
				d={line(offset(neck, 0, 4), sternum, offset(hip, 0, 5))}
				fill="none"
				stroke="#eafff7"
				strokeOpacity={0.76}
				strokeWidth={1.4}
			/>
			<circle cx={sternum.x} cy={sternum.y} r={3.5} fill="#edfff8" />
			<ellipse
				cx={head.x}
				cy={head.y}
				rx={23}
				ry={29}
				fill={`url(#${id}-body)`}
				stroke={accent}
				strokeWidth={2.4}
				transform={`rotate(${tilt} ${head.x} ${head.y})`}
			/>
			<g
				transform={`translate(${head.x} ${head.y}) rotate(${tilt})`}
				fill="none"
				stroke="#edfff8"
				strokeLinecap="round"
			>
				<path d="M -14 1 Q 0 -5 14 1" strokeWidth={1.75} strokeOpacity={0.83} />
				<path d="M 0 -20 Q 6 -1 1 12" strokeWidth={1.05} strokeOpacity={0.46} />
			</g>
		</>
	);
};

const MotionTrace = ({
	frame,
	duration,
	travelRange,
	current,
	accent,
}: {
	frame: number;
	duration: number;
	travelRange: number;
	current: Pose;
	accent: string;
}) => {
	const history = Array.from({ length: 19 }, (_, index) => {
		const age = (19 - index) * 4;
		return { age, hip: poseAt(frame - age, duration, travelRange).hip };
	});
	return (
		<>
			{[44, 24].map((age, index) => (
				<g key={age} opacity={index === 0 ? 0.19 : 0.37}>
					<Outline
						pose={poseAt(frame - age, duration, travelRange)}
						accent={accent}
					/>
				</g>
			))}
			<g fill="none" stroke={accent}>
				<path
					d={line(...history.map((sample) => sample.hip), current.hip)}
					strokeWidth={1.1}
					strokeOpacity={0.66}
					strokeDasharray="4 5"
				/>
				{history
					.filter(({ age }) => (76 - age) % 12 === 0)
					.map(({ age, hip }) => (
						<circle
							key={age}
							cx={hip.x}
							cy={hip.y}
							r={2.7}
							fill={accent}
							opacity={0.2 + (76 - age) / 120}
						/>
					))}
			</g>
		</>
	);
};

const Grid = ({ accent, id }: { accent: string; id: string }) => (
	<>
		<rect {...STAGE} rx={16} fill="#0b191e" />
		<rect {...STAGE} rx={16} fill={`url(#${id}-field)`} />
		<rect {...STAGE} rx={16} fill={`url(#${id}-grid)`} />
		<path
			d="M 56 558 H 1224 M 640 146 V 614"
			fill="none"
			stroke="#adc6c9"
			strokeWidth={1}
			opacity={0.24}
		/>
		<rect {...STAGE} rx={16} fill="none" stroke="#273c44" />
		<g fontFamily={MONO} fontSize={10} letterSpacing={1.25} fill="#859b9e">
			{AXIS_MARKS.map((mark) => (
				<text
					key={mark}
					x={ORIGIN + mark}
					y={593}
					textAnchor="middle"
					fill={mark === 0 ? accent : undefined}
				>
					{mark > 0 ? "+" : ""}
					{mark}
				</text>
			))}
			<text x={81} y={175}>
				Y / PX
			</text>
			<text x={1199} y={175} textAnchor="end">
				X / PX
			</text>
			{[96, 192, 288].map((mark) => (
				<text key={mark} x={81} y={BASELINE - mark + 4}>
					{mark}
				</text>
			))}
		</g>
	</>
);

const Timeline = ({
	frame,
	fps,
	duration,
	accent,
}: {
	frame: number;
	fps: number;
	duration: number;
	accent: string;
}) => {
	const track = { left: 216, right: 1224, y: 663 };
	const elapsed = (frame / fps).toFixed(2);
	const total = duration / fps;
	const playhead = track.left + ((track.right - track.left) * frame) / duration;
	return (
		<g fontFamily={MONO}>
			<text x={56} y={663} fontSize={23} fill="#edf7f3">
				{elapsed.padStart(5, "0")}
			</text>
			<text x={136} y={662} fontSize={11} letterSpacing={1.4} fill="#93a9ad">
				SEC
			</text>
			<path
				d={line(point(track.left, track.y), point(track.right, track.y))}
				stroke="#2d4248"
				strokeWidth={2}
			/>
			<path
				d={line(point(track.left, track.y), point(playhead, track.y))}
				stroke={accent}
				strokeWidth={2}
				opacity={0.7}
			/>
			{Array.from({ length: 9 }, (_, index) => {
				const x = track.left + ((track.right - track.left) * index) / 8;
				return (
					<g key={x}>
						<line
							x1={x}
							y1={track.y - 5}
							x2={x}
							y2={track.y + 5}
							stroke="#597479"
						/>
						{index % 2 === 0 && (
							<text
								x={x}
								y={687}
								fontSize={10}
								fill="#93a9ad"
								textAnchor={index === 8 ? "end" : "middle"}
							>
								{(total * index) / 8}s
							</text>
						)}
					</g>
				);
			})}
			<circle cx={playhead} cy={track.y} r={4.75} fill={accent} />
			<circle
				cx={playhead}
				cy={track.y}
				r={9}
				fill="none"
				stroke={accent}
				strokeOpacity={0.45}
			/>
		</g>
	);
};

export const LightInMotion = ({
	title,
	accent,
	travelRange,
	showTrail,
}: z.infer<typeof lightInMotionSchema>) => {
	const frame = useCurrentFrame();
	const { width, height, durationInFrames, fps } = useVideoConfig();
	const id = `motion-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
	const pose = poseAt(frame, durationInFrames, travelRange);
	const hipX = Math.round(pose.hip.x - ORIGIN);
	const hipY = Math.round(BASELINE - pose.hip.y);
	const headingSize = Math.min(59, 980 / Math.max(1, Array.from(title).length));

	return (
		<AbsoluteFill style={{ backgroundColor: "#081217" }}>
			<svg
				viewBox={`0 0 ${width} ${height}`}
				width="100%"
				height="100%"
				role="img"
				aria-label={`${title}. A luminous articulated figure moves across a two-dimensional grid.`}
			>
				<defs>
					<pattern
						id={`${id}-minor`}
						x={ORIGIN}
						y={BASELINE}
						width={32}
						height={32}
						patternUnits="userSpaceOnUse"
					>
						<path
							d="M 32 0 H 0 V 32"
							fill="none"
							stroke="#89adae"
							strokeOpacity={0.1}
							strokeWidth={1}
						/>
					</pattern>
					<pattern
						id={`${id}-grid`}
						x={ORIGIN}
						y={BASELINE}
						width={128}
						height={128}
						patternUnits="userSpaceOnUse"
					>
						<rect width={128} height={128} fill={`url(#${id}-minor)`} />
						<path
							d="M 128 0 H 0 V 128"
							fill="none"
							stroke="#9dbebf"
							strokeOpacity={0.2}
						/>
					</pattern>
					<radialGradient id={`${id}-field`} cx="50%" cy="65%" r="59%">
						<stop stopColor={accent} stopOpacity={0.13} />
						<stop offset="100%" stopColor={accent} stopOpacity={0} />
					</radialGradient>
					<radialGradient id={`${id}-body`} cx="50%" cy="22%" r="85%">
						<stop stopColor="#eafff7" stopOpacity={0.98} />
						<stop offset="42%" stopColor={accent} />
						<stop offset="100%" stopColor="#173c3d" />
					</radialGradient>
					<filter
						id={`${id}-glow`}
						x="-35%"
						y="-35%"
						width="170%"
						height="170%"
					>
						<feGaussianBlur stdDeviation={14} />
					</filter>
					<clipPath id={`${id}-stage`}>
						<rect {...STAGE} rx={16} />
					</clipPath>
				</defs>

				<g fontFamily={MONO} fontSize={11} letterSpacing={2}>
					<circle cx={61} cy={46} r={4} fill={accent} />
					<text x={75} y={50} fill="#9eb9ba">
						MOTION STUDY
					</text>
					<text x={1224} y={50} textAnchor="end" fill="#9eb9ba">
						{fps} FPS / 2D TRACKING
					</text>
					<text x={1224} y={108} textAnchor="end" fill={accent}>
						<tspan>X {hipX}</tspan>
						<tspan dx={15}>Y {hipY}</tspan>
					</text>
				</g>
				<text
					x={53}
					y={115}
					style={{
						fontFamily: 'Inter, "Segoe UI", Arial, sans-serif',
						fontWeight: 650,
						letterSpacing: "-0.055em",
					}}
					fill="#edf7f3"
					fontSize={headingSize}
				>
					{title}
				</text>

				<Grid accent={accent} id={id} />
				<g clipPath={`url(#${id}-stage)`}>
					<path
						d={line(point(pose.hip.x, BASELINE), pose.hip)}
						fill="none"
						stroke={accent}
						strokeOpacity={0.34}
						strokeDasharray="2 6"
					/>
					<ellipse
						cx={pose.hip.x}
						cy={BASELINE}
						rx={86}
						ry={10}
						fill={accent}
						opacity={0.12}
					/>
					<ellipse
						cx={pose.hip.x}
						cy={BASELINE}
						rx={46}
						ry={4}
						fill={accent}
						opacity={0.19}
					/>
					{showTrail && (
						<MotionTrace
							frame={frame}
							duration={durationInFrames}
							travelRange={travelRange}
							current={pose}
							accent={accent}
						/>
					)}
					<Figure pose={pose} accent={accent} id={id} />
					<path
						d={line(
							point(pose.hip.x - 6, BASELINE),
							point(pose.hip.x + 6, BASELINE),
						)}
						fill="none"
						stroke={accent}
						strokeWidth={2}
						strokeLinecap="round"
					/>
				</g>
				<Timeline
					fps={fps}
					frame={frame}
					duration={durationInFrames}
					accent={accent}
				/>
			</svg>
		</AbsoluteFill>
	);
};
