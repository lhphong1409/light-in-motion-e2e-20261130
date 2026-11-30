import { Composition } from "remotion";
import { LightInMotion, lightInMotionSchema } from "./LightInMotion";

export const RemotionRoot = () => (
	<Composition
		id="LightInMotion"
		component={LightInMotion}
		width={1280}
		height={720}
		fps={30}
		durationInFrames={240}
		schema={lightInMotionSchema}
		defaultProps={{
			title: "Light in Motion",
			accent: "#5DE9D0",
			travelRange: 100,
			showTrail: true,
		}}
	/>
);
