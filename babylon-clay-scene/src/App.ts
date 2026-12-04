import { Scene } from "@babylonjs/core/scene";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Vector3, Quaternion, Matrix } from "@babylonjs/core/Maths/math.vector";
import { SceneLoader } from "@babylonjs/core/Loading/sceneLoader";
import { ImportMeshAsync } from "@babylonjs/core/Loading/sceneLoader";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { WebXRState } from "@babylonjs/core/XR/webXRTypes";
import { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { CubeTexture } from "@babylonjs/core/Materials/Textures/cubeTexture";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { Ray } from "@babylonjs/core/Culling/ray";

import HavokPhysics from "@babylonjs/havok";

import "@babylonjs/core/Loading/loadingScreen";
import "@babylonjs/core/Loading/Plugins/babylonFileLoader";

import "@babylonjs/core/Cameras/universalCamera";

import "@babylonjs/core/Meshes/groundMesh";

import "@babylonjs/core/Lights/directionalLight";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";

import "@babylonjs/core/Materials/PBR/pbrMaterial";
import "@babylonjs/core/Materials/standardMaterial";
import "@babylonjs/core/XR/features/WebXRDepthSensing";
import { WebXRDefaultExperience } from "@babylonjs/core/XR/webXRDefaultExperience";

import "@babylonjs/core/Rendering/depthRendererSceneComponent";
import "@babylonjs/core/Rendering/prePassRendererSceneComponent";

import "@babylonjs/core/Materials/Textures/Loaders/envTextureLoader";

import "@babylonjs/core/Physics";

import "@babylonjs/materials/sky";

import "@babylonjs/loaders/glTF";

// Pulls in the rest of @babylonjs/core's shader registrations (every
// Effect.ShadersStore entry, not just the ones reached by the deep imports
// above). Added 2026-10-28 after repeatedly hitting "FRAGMENT SHADER ERROR"
// with the fetched source being index.html -- a specific post-process
// effect's shader (used internally by the depth/prePass renderer components
// imported above) wasn't in Vite's pre-bundled dependency graph, since
// nothing we import reaches it directly, so Babylon fell back to fetching
// it over HTTP, 404'd, and got Vite's SPA fallback HTML instead. This is a
// known Babylon side effect: importing it also populates `window.BABYLON`
// with every class (guarded by `if (!BABYLONGLOBAL[key])`, so it never
// overwrites what we set explicitly below), which also makes the minimal
// shim below effectively a fallback rather than the only source of truth.
import "@babylonjs/core/Legacy/legacy";

// Set up minimal BABYLON global — A2FAvatar.js uses BABYLON.ImportMeshAsync
// and checks BABYLON.VRMFileLoader. Matrix is needed for the matrix-based
// eye-gaze math in _tickGaze (see A2FAvatar.js).
(window as any).BABYLON = {
	...(window as any).BABYLON,
	ImportMeshAsync,
	SceneLoader,
	Quaternion,
	Vector3,
	Matrix,
};

// @ts-ignore
import { A2FAvatar } from '../A2FAvatar.js';

export class App {
	public canvas: HTMLCanvasElement;
	public engine: Engine | null = null;
	public scene: Scene | null = null;
	private keys = new Map<string, boolean>();
	private mouseMovement = { x: 0, y: 0 };
	private yaw = 0;   // Horizontal rotation (left/right)
	private pitch = 0; // Vertical rotation (up/down)

	constructor() {
		const canvasElement = document.getElementById('canvas') as HTMLCanvasElement;
		if (!canvasElement) {
			throw new Error('Canvas element not found');
		}
		this.canvas = canvasElement;

		// Track keyboard input
		window.addEventListener('keydown', (e) => this.keys.set(e.key.toLowerCase(), true));
		window.addEventListener('keyup', (e) => this.keys.set(e.key.toLowerCase(), false));

		// Track mouse delta for head rotation (relative movement only)
		window.addEventListener('mousemove', (e) => {
			this.mouseMovement.x = e.movementX;
			this.mouseMovement.y = e.movementY;
		});

		// Lock pointer on click for rotation control
		this.canvas.addEventListener('click', () => {
			this.canvas.requestPointerLock = (this.canvas as any).requestPointerLock || (this.canvas as any).mozRequestPointerLock;
			this.canvas.requestPointerLock();
		});

		// Unlock pointer on ESC
		document.addEventListener('pointerlockchange', () => {
			if (!document.pointerLockElement) {
				console.log('[App] Pointer unlocked. Click canvas to look around again.');
			}
		});
	}

	public async init(): Promise<void> {
		this.engine = new Engine(this.canvas, true, {
			stencil: true,
			antialias: true,
			audioEngine: true,
			adaptToDeviceRatio: true,
			disableWebGL2Support: false,
			useHighPrecisionFloats: true,
			powerPreference: "high-performance",
			failIfMajorPerformanceCaveat: false,
		});

		this.scene = new Scene(this.engine);

		await this._handleLoad();

		// Handle window resize
		window.addEventListener("resize", () => {
			this.engine?.resize();
		});

		// P: print the camera pose, to paste back in as the default start view.
		window.addEventListener("keydown", (e) => {
			if (e.key !== "p" && e.key !== "P") return;
			const cam = this.scene?.activeCamera as any;
			if (!cam) return;
			const f = (v: Vector3) => `${v.x.toFixed(2)}, ${v.y.toFixed(2)}, ${v.z.toFixed(2)}`;
			const target = cam.getTarget ? cam.getTarget() : cam.position.add(cam.getDirection(Vector3.Forward()));
			console.log(`[camera] position (${f(cam.position)})  target (${f(target)})`);
		});

		// Start render loop
		this.engine.runRenderLoop(() => {
			//console.log(this.scene?.activeCamera?.position);
			this.scene?.render();
		});
	}

	private async _handleLoad(): Promise<void> {
		if (!this.engine || !this.scene) { return; }

		console.log('[App] Starting _handleLoad...');

		let avatar: any;
		let secondCharacter: any;

		try {
			console.log('[App] Initializing Havok physics...');
			const havok = await HavokPhysics();
			this.scene.enablePhysics(new Vector3(0, -981, 0), new HavokPlugin(true, havok));
			console.log('[App] Physics enabled');
		} catch (e) {
			console.error('[App] Physics init failed:', e);
			return;
		}

		// Which base environment to load. Default: the Clay Ave scene exported from the
		// Unreal project (public/scene/unreal/clay_ave.glb). Add ?env=legacy to the URL
		// to load the previous base scene (public/scene/example.babylon) instead.
		const envMode = new URLSearchParams(window.location.search).get('env') === 'legacy' ? 'legacy' : 'unreal';

		try {
			if (envMode === 'legacy') {
				console.log('[App] Loading babylon scene (legacy base)...');
				SceneLoader.ForceFullSceneLoadingForIncremental = true;
				await SceneLoader.AppendAsync(`${import.meta.env.BASE_URL}scene/`, "example.babylon", this.scene);
			} else {
				console.log('[App] Loading Unreal Clay Ave scene...');
				await this._loadUnrealEnvironment();
			}
			await this.scene.whenReadyAsync();
			console.log('[App] Scene loaded');
		} catch (e) {
			console.error('[App] Scene load failed:', e);
			return;
		}

		try {
			console.log('[App] Attaching camera controls...');
			if (this.scene.activeCamera) {
				this.scene.activeCamera.attachControl();
				// Override the .babylon file's baked-in start position (far from
				// the avatars) so the scene opens facing them directly, instead of
				// requiring manual navigation to find them. Avatars are hardcoded
				// below around (5000-5300, 5.5, -400 to -600).
				this.scene.activeCamera.position = new Vector3(4700, 160, -350);
				(this.scene.activeCamera as any).setTarget(new Vector3(5100, 100, -500));
			}
			console.log('[App] Camera ready');
		} catch (e) {
			console.error('[App] Camera setup failed:', e);
		}

		try {
			console.log('[App] Loading avatars...');
			avatar = new A2FAvatar(this.scene);
			await avatar.loadManifest(`${import.meta.env.BASE_URL}scene.json`);

			secondCharacter = new A2FAvatar(this.scene);
			await secondCharacter.loadManifest(`${import.meta.env.BASE_URL}scene2.json`);

			console.log('[App] Avatar loaded. rootNode:', avatar.rootNode?.name,
				'faceMesh:', avatar.faceMesh?.name, 'clips:', avatar.clips.length);

			if (avatar.rootNode) {
				avatar.rootNode.position = new Vector3(5000, 5.5, -400);
				avatar.rootNode.rotation = new Vector3(0, -4 * Math.PI / 3, 0);
				avatar.rootNode.scaling = new Vector3(175, 175, 175);
			}

			if (secondCharacter.rootNode) {
				secondCharacter.rootNode.position = new Vector3(5300, 5.5, -600);
				secondCharacter.rootNode.rotation = new Vector3(0, -1 * Math.PI / 3, 0);
				secondCharacter.rootNode.scaling = new Vector3(175, 175, 175);
			}

			const findBoneIn = (root: any, name: string) => {
				const descendants = root.getDescendants(false);
				return descendants.find((t: any) => t.name === name)
					?? descendants.find((t: any) => t.name.toLowerCase().includes(name.toLowerCase()));
			};
			const armDown = (75 * Math.PI) / 180;
			for (const root of [avatar.rootNode, secondCharacter.rootNode]) {
				if (!root) continue;
				const leftArm  = findBoneIn(root, 'LeftArm');
				const rightArm = findBoneIn(root, 'RightArm');
				if (leftArm)  leftArm.rotationQuaternion  = Quaternion.RotationAxis(new Vector3(1, 0, 0), -armDown);
				if (rightArm) rightArm.rotationQuaternion = Quaternion.RotationAxis(new Vector3(1, 0, 0), -armDown);
			}
			this._frameCameraOnFace(avatar);
			console.log('[App] Avatars configured');
		} catch (e) {
			console.error('[App] Avatar setup failed:', e);
		}

		// environment.json props (e.g. the police car) were placed for the legacy base;
		// the Unreal scene already contains its own cars, so only load them there.
		if (envMode === 'legacy') {
			try {
				console.log('[App] Loading environment objects...');
				await this._loadEnvironmentObjects(`${import.meta.env.BASE_URL}environment.json`);
				console.log('[App] Environment objects loaded');
			} catch (e) {
				console.error('[App] Environment object loading failed:', e);
			}
		}

		console.log('[App] Initializing WebXR...');
		try {
			const xrHelper = await WebXRDefaultExperience.CreateAsync(this.scene);
			console.log('[App] WebXR CreateAsync returned');
			
			if (xrHelper) {
				console.log('[App] WebXR ready — Controls: WASD=move, Space/Ctrl=up/down, Mouse=look around (Click to lock)');
				
				const xrCamera = xrHelper.baseExperience.camera;
				const speed = 35;
				let lastFrameTime = performance.now();
				let isXRActive = false;

				console.log('[App] Adding XR state observer...');
				xrHelper.baseExperience.onStateChangedObservable.add((state) => {
					console.log('[App] XR state changed:', state);
					isXRActive = state === WebXRState.IN_XR;
					if (isXRActive) {
						console.log('[App] Entered XR mode');
					} else {
						console.log('[App] Exited XR mode');
					}
				});

				console.log('[App] Adding render observer...');
				this.scene.onBeforeRenderObservable.add(() => {
					try {
						const now = performance.now();
						const dt = (now - lastFrameTime) / 1000;
						lastFrameTime = now;

						const moveDistance = speed * dt;

						const forward = xrCamera.getDirection(Vector3.Forward());
						const right = xrCamera.getDirection(Vector3.Right());
						const up = Vector3.Up();

						let movement = Vector3.Zero();

						if (this.keys.get('w')) movement.addInPlace(forward.scale(moveDistance));
						if (this.keys.get('s')) movement.addInPlace(forward.scale(-moveDistance));
						if (this.keys.get('d')) movement.addInPlace(right.scale(moveDistance));
						if (this.keys.get('a')) movement.addInPlace(right.scale(-moveDistance));

						if (this.keys.get(' ')) movement.addInPlace(up.scale(moveDistance));
						if (this.keys.get('control')) movement.addInPlace(up.scale(-moveDistance));

						if (!movement.equals(Vector3.Zero())) {
							xrCamera.position.addInPlace(movement);
						}

						if (document.pointerLockElement === this.canvas) {
							const mouseSensitivity = 0.005;
							this.yaw += this.mouseMovement.x * mouseSensitivity;
							this.pitch += this.mouseMovement.y * mouseSensitivity;

							this.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.pitch));

							const rot = Quaternion.RotationYawPitchRoll(this.yaw, this.pitch, 0);
							xrCamera.rotationQuaternion = rot;
						}

						this.mouseMovement.x = 0;
						this.mouseMovement.y = 0;
					} catch (renderErr) {
						console.error('[App] Render loop error:', renderErr);
					}
				});
				console.log('[App] Render observer added');
			}
		} catch (e) {
			console.error('[App] WebXR initialization failed:', e);
		}

		console.log('[App] _handleLoad complete');

		// Build clip playback UI
		this._createAvatarUI(avatar, secondCharacter);
	}

	/** Start the desktop camera face-on to an avatar, at roughly conversation distance. */
	/**
	 * Loads the Clay Ave scene exported from the Unreal project as one .glb
	 * (Lvl_FirstPerson, File > Export All) and sets up what example.babylon used to
	 * provide: camera, lighting and sky lighting.
	 *
	 * Placement: the export is in meters, and this scene uses 175 units per meter
	 * (avatars are 1.73 m models at scaling 175), so the whole export is scaled ×175.
	 * Unreal's PlayerStart sits at the export's origin, so that origin goes where the
	 * avatars stand; the ground is then found with a downward ray and moved to the
	 * avatars' foot height.
	 */
	private async _loadUnrealEnvironment(): Promise<void> {
		if (!this.scene) return;
		const UNITS_PER_METER = 175;
		const AVATAR_AREA = new Vector3(5150, 0, -500); // midpoint of the two avatars
		const AVATAR_FOOT_Y = 5.5;

		// Camera: same settings as example.babylon's UniversalCamera.
		const camera = new UniversalCamera('camera', new Vector3(4700, 160, -350), this.scene);
		camera.speed = 500;
		camera.minZ = 1;
		camera.maxZ = 1000000;
		camera.fov = 0.8;
		this.scene.activeCamera = camera;

		// Lighting: the old scene's sky lighting (country.env) plus a sun and fill light.
		this.scene.environmentTexture = CubeTexture.CreateFromPrefilteredData(
			`${import.meta.env.BASE_URL}scene/assets/country.env`, this.scene);
		this.scene.clearColor = new Color4(0.2, 0.2, 0.3, 1);
		const sun = new DirectionalLight('sun', new Vector3(-1, -2, -1), this.scene);
		sun.intensity = 3;
		const fill = new HemisphericLight('fill', new Vector3(0, 1, 0), this.scene);
		fill.intensity = 0.4;

		const result = await ImportMeshAsync(`${import.meta.env.BASE_URL}scene/unreal/clay_ave.glb`, this.scene);
		// Unreal's exported lights don't translate (units/brightness differ); use ours instead.
		result.lights.forEach((l) => l.dispose());

		const root = result.meshes[0]; // glTF loader's __root__ (already carries the handedness flip)
		root.name = 'clay_ave_unreal';
		root.scaling.scaleInPlace(UNITS_PER_METER);
		root.position.copyFrom(AVATAR_AREA);
		root.computeWorldMatrix(true);
		result.meshes.forEach((m) => m.computeWorldMatrix(true));

		// Snap the ground under the avatars to their foot height.
		const envMeshes = new Set(result.meshes);
		const hit = this.scene.pickWithRay(
			new Ray(new Vector3(AVATAR_AREA.x, 1e5, AVATAR_AREA.z), new Vector3(0, -1, 0), 2e5),
			(m) => envMeshes.has(m as any) && m.isVisible && m.getTotalVertices() > 0);
		if (hit?.hit && hit.pickedPoint) {
			root.position.y += AVATAR_FOOT_Y - hit.pickedPoint.y;
			console.log(`[App] Unreal scene ground at avatars: ${hit.pickedPoint.y.toFixed(1)} → moved to ${AVATAR_FOOT_Y}`);
		} else {
			console.warn('[App] No ground found under the avatars in the Unreal scene; left at its export height');
		}

		// The scene is static: freeze world matrices so 7k+ nodes aren't recomputed every frame.
		result.meshes.forEach((m) => { m.computeWorldMatrix(true); m.freezeWorldMatrix(); });
		console.log(`[App] Unreal scene: ${result.meshes.length} meshes, ${result.lights.length} lights removed`);
	}

	private _frameCameraOnFace(target: any) {
		const camera = this.scene?.activeCamera as any;
		const { headBone, leftEyeBone, rightEyeBone } = target ?? {};
		if (!camera || !headBone || !leftEyeBone || !rightEyeBone) {
			console.warn('[App] Face framing skipped: missing camera or head/eye bones');
			return;
		}

		// World matrices are stale until the next render; refresh the chain top-down.
		const refresh = (node: any) => {
			const chain: any[] = [];
			for (let n = node; n; n = n.parent) chain.unshift(n);
			chain.forEach((n) => n.computeWorldMatrix(true));
		};
		[headBone, leftEyeBone, rightEyeBone].forEach(refresh);

		const head = headBone.getAbsolutePosition().clone();
		const left = leftEyeBone.getAbsolutePosition().clone();
		const right = rightEyeBone.getAbsolutePosition().clone();
		const eyes = left.add(right).scale(0.5);

		// Eyes sit in front of the head pivot, so this is "forward" whatever the
		// model's handedness or yaw. Distance scales off eye spacing (~6.3cm IRL).
		const forward = eyes.subtract(head);
		forward.y = 0;
		if (forward.lengthSquared() < 1e-8) return;
		forward.normalize();
		const distance = Vector3.Distance(left, right) * 10;

		camera.position = eyes.add(forward.scale(distance));
		camera.setTarget(eyes);
		if (camera.minZ > distance * 0.1) camera.minZ = distance * 0.1;
	}

	/**
	 * Loads a single .glb (or VRM, same loader) asset into the scene at
	 * runtime. This is the reusable mechanism VRE-102 asks for -- environment/
	 * object assets Kevin exports, loaded individually instead of pre-combined
	 * into the base `.babylon` scene via the Editor. Positioning is left to
	 * the caller -- see `_loadEnvironmentObjects` for the data-driven caller.
	 */
	private async _loadGlbAsset(
		path: string,
		hideAfterLoad: boolean = false,
		transform?: { position?: Vector3; rotation?: Vector3; scaling?: Vector3 }
	) {
		const result = await ImportMeshAsync(path, this.scene!, { pluginExtension: ".glb" });
		const root = result.meshes[0] ?? null;
		if (root && transform) {
			if (transform.position) root.position = transform.position;
			if (transform.rotation) root.rotation = transform.rotation;
			if (transform.scaling) root.scaling = transform.scaling;
		}
		if (hideAfterLoad) {
			result.meshes.forEach((m) => m.setEnabled(false));
		}
		return result;
	}

	/**
	 * Loads `public/environment.json` (VRE-107's placement schema) and places
	 * every instance it lists via `_loadGlbAsset`. Schema shape:
	 *   { "objects": [ { "asset": "<path under public/>", "instances": [
	 *       { "id"?: string, "position"?: [x,y,z], "rotation"?: [x,y,z] (radians),
	 *         "scaling"?: [x,y,z] } ] } ] }
	 * Grouped by asset with a list of per-placement instances, rather than one
	 * full block per instance, so many copies of the same prop (trees, cones,
	 * etc.) don't each repeat the asset path -- the gap called out in
	 * docs/PROJECT_GAPS.md. position/rotation/scaling are the same plain
	 * Babylon scene-space values already used for avatar placement above
	 * (rotation as Euler radians, not a quaternion) -- the .glb itself is
	 * responsible for correct orientation via the standard glTF axis
	 * convention, same as it already is for the avatar VRM files, so this
	 * schema doesn't need its own Unreal/Babylon axis-mismatch handling.
	 * One failed instance is logged and skipped, not fatal to the rest.
	 */
	private async _loadEnvironmentObjects(manifestPath: string): Promise<void> {
		const resp = await fetch(manifestPath);
		if (!resp.ok) throw new Error(`Failed to load environment manifest: HTTP ${resp.status}`);
		const manifest: {
			objects: Array<{
				asset: string;
				instances: Array<{
					id?: string;
					position?: [number, number, number];
					rotation?: [number, number, number];
					scaling?: [number, number, number];
				}>;
			}>;
		} = await resp.json();

		for (const obj of manifest.objects ?? []) {
			const assetPath = `${import.meta.env.BASE_URL}${obj.asset}`;
			for (const instance of obj.instances ?? []) {
				try {
					await this._loadGlbAsset(assetPath, false, {
						position: instance.position ? new Vector3(...instance.position) : undefined,
						rotation: instance.rotation ? new Vector3(...instance.rotation) : undefined,
						scaling: instance.scaling ? new Vector3(...instance.scaling) : undefined,
					});
				} catch (e) {
					console.error(`[App] Failed to load environment instance "${instance.id ?? '(unnamed)'}" of "${obj.asset}":`, e);
				}
			}
		}
	}

	private _createAvatarUI(avatar: any, secondCharacter:any): void {
		const container = document.createElement('div');
		container.style.cssText = 'position:fixed;top:16px;right:16px;display:flex;flex-direction:column;gap:8px;z-index:50;';

		const makeBtn = (label: string, onClick: () => void) => {
			const btn = document.createElement('button');
			btn.textContent = label;
			btn.style.cssText = 'padding:8px 16px;background:#2563eb;color:#fff;border:none;border-radius:6px;cursor:pointer;font-size:14px;font-family:sans-serif;';
			btn.addEventListener('mouseenter', () => btn.style.background = '#1d4ed8');
			btn.addEventListener('mouseleave', () => btn.style.background = '#2563eb');
			btn.addEventListener('click', onClick);
			return btn;
		};

		container.appendChild(makeBtn('Play All', 
			() => {
				avatar.playSequence();
				secondCharacter.playSequence();
			}));

		avatar.clips.forEach((clip: any, i: number) => {
			container.appendChild(makeBtn(clip.id, () => avatar.playClip(i)));
		});

		container.appendChild(makeBtn('Stop', () => {
			avatar.stopAndReset();
			secondCharacter.stopAndReset();
		}));

		// Live A/V sync nudge: [ = face earlier, ] = face later, \ = reset.
		const avatars = [avatar, secondCharacter].filter(Boolean);
		const syncLabel = document.createElement('div');
		syncLabel.style.cssText = 'padding:6px 10px;background:rgba(0,0,0,0.65);color:#fff;border-radius:6px;font:13px monospace;';
		const renderSync = () => {
			const ms = Math.round((avatars[0]?.syncOffset ?? 0) * 1000);
			const dir = ms > 0 ? 'face later' : ms < 0 ? 'face earlier' : 'no offset';
			syncLabel.textContent = `Sync ${ms >= 0 ? '+' : ''}${ms} ms (${dir})  [ ] \\`;
		};
		window.addEventListener('keydown', (e) => {
			const step = e.key === ']' ? 0.02 : e.key === '[' ? -0.02 : null;
			if (step === null && e.key !== '\\') return;
			for (const a of avatars) {
				a.syncOffset = step === null ? 0 : Math.round((a.syncOffset + step) * 1000) / 1000;
			}
			renderSync();
			console.log(`[sync] syncOffset = ${avatars[0].syncOffset}`);
		});
		renderSync();
		container.appendChild(syncLabel);

		document.body.appendChild(container);
	}

	public dispose(): void {
		this.scene?.dispose();
		this.engine?.dispose();
	}
} 
