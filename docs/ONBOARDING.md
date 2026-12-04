# VRET Onboarding

Welcome to VRET (Virtual Reality Exposure Therapy), a Stony Brook VIP project. This page is meant to get you up to speed quickly: what we are building, how the work is split up, how far my team and I have gotten, and which tools we utilize. Everything here reflects where the project stood in **November 2026**, at the end of the Fall semester.

## Project overview

The goal of VRET is to recreate real-world traumatic scenarios in VR, so that exposure therapy can happen in a controlled and repeatable setting. On top of that, we want to test the tool with real participants and measure whether it actually helps them.

**Current project goal:** our first scenario, a traffic stop. A white police officer aggressively pulls over an innocent Black driver on a residential street (Clay Ave), and the user plays the driver in first person. The scene ends with the driver being made to step out of the car with their hands up. It then fades to black and hands off to a guided debrief. In addition, clinicians will get a menu to soften certain triggers (e.g., siren volume, how hostile the bystander crowd is), since the right intensity differs from person to person. The full design is in [FIRST_SCENE_FRAMING.md](FIRST_SCENE_FRAMING.md).

It is important not to confuse our two demos:
- **Mock demo:** a dry run of the whole tool chain, built on top of last semester's existing scene and characters. Its purpose is to prove that we can build and deploy everything end to end, and it was the main priority this Fall.
- **Real demo:** the actual traffic-stop scene, with its own script, characters, and clinical review. This is the target for Spring.

For Spring 2027, the main goals are:
- running test sessions with real participants (around 10)
- analyzing the interview and survey data
- building a lightweight authoring tool, so that new scenarios do not require hand-editing files
- adding NPC behavior
- keeping the VR deployment stable throughout testing

## Key terms

- **Exposure therapy:** a treatment where a person is gradually and safely exposed to something tied to their trauma, so that their fear response weakens over time.
- **VRET:** Virtual Reality Exposure Therapy, i.e., exposure therapy delivered through a VR headset.
- **Scenario:** one complete VR experience built around a specific traumatic situation (e.g., the traffic stop), including its 3D environment, characters, dialogue, and events from start to finish. The project may support more scenarios later (e.g., a thunderstorm for a storm phobia).
- **IRB:** the university's Institutional Review Board, which has to approve any study involving human participants before testing can start.
- **Likert scale:** a survey question answered on a rating scale (e.g., 1 = strongly disagree to 5 = strongly agree).
- **Posttraumatic Growth Inventory (PTGI):** a standard questionnaire that measures positive change a person experiences after trauma.
- **NPC:** a non-player character, i.e., any character in the scene that the user does not control (e.g., the officer).
- **Babylon.js:** the JavaScript 3D engine our app is built with. It runs in a web browser.
- **WebXR:** the browser standard that lets a web page run in a VR headset.
- **Unreal Engine:** a game engine we use to build the 3D street scene. It is an authoring tool for us, not what ships to the headset.
- **Diversion:** a version-control system similar to git, but built to handle the very large files that game engines produce.
- **VRM:** a standard file format for humanoid 3D avatars.
- **VRMA:** the VRM standard file format for body animation (e.g., an idle or walking clip).
- **Blend shapes:** preset facial poses on an avatar (e.g., "jawOpen") that get mixed together to form expressions.
- **ARKit-52:** a standard set of 52 facial blend shapes. Since our avatars and tools all use it, any face-animation tool can drive any avatar.
- **LAM Audio2Expression:** an AI model that takes a voice recording and outputs facial blend shape values for every frame.
- **QwenTTS:** an offline text-to-speech tool that can clone a voice.
- **Motion capture (mocap):** recording a real person's movement with sensors and turning it into animation data.
- **Idle animation:** the subtle movement a character makes while standing still (breathing, shifting weight), so that it does not look frozen.
- **Validation tooling:** scripts that check scene files, models, and audio for errors before they reach the app.

## How we work

- Weekly meeting: the whole team and our faculty advisor meet **Fridays, 3:30–4:30 PM**. This meeting sets the agenda for the week.
- Communication: day-to-day discussion happens on Discord, and occasionally over email.
- Tasks: we track tasks in Linear (workspace "VRET Stony Brook"). Each person gets a "Week of X" task with their goals for that week.
- Code/docs: everything lives on GitHub at [SBU-VRET/VRET-Project](https://github.com/SBU-VRET/VRET-Project). The older repo from previous semesters (TLTMedia/VRET) is only used as a reference.
- Unreal scene: the 3D street scene is stored in Diversion (repo "VRET 5.8").
- Voice recordings: these are kept in the team's shared Google Drive.
- Time: VIP is 3 hours a week per credit. This is typically split into 1 hour of meeting, 1 hour of independent work, and 1 hour of research.

## The parallel tracks

The work is split into five tracks that run at the same time, and each one has an owner. Each person's weekly plan can be found in `team/<name>/PLAN.md`.

| Track | What it covers | Fall owner(s) |
|---|---|---|
| 1. Clinical and therapy design | The scene script, outreach to clinicians, IRB approval, study questionnaires, and a therapy-only scene | Jayden |
| 2. Environment and scene authoring | Building the Clay Ave street scene in Unreal, the scene-file format, and automation that generates scene files | Kevin, Amanda, Coco |
| 3. VR deployment | Getting the experience to run on the Meta Quest 3/3s, VR interaction (controllers/hand tracking), and making sure Unreal and Babylon.js work together | Kevin |
| 4. Characters and animation | Avatars, voice lines, facial animation from audio, lip sync, and idle/body animation | Fahim (facial and idle), Carlos (body animation) |
| 5. Repo, pipeline, and coordination | Repo structure, the build, documentation, the Babylon.js app, meeting notes, and Linear | Fahim |

In terms of how these connect, the environment (track 2) and the characters (track 4) both feed into the Babylon.js app, which track 3 then deploys to the headset. Meanwhile, track 1 decides what the scene needs to contain and how it will be tested.

## Where things stand (end of Fall 2026)

### 1. Clinical and therapy design
- My team and I defined the first scene: the traffic stop, its characters, the trigger-softening idea, and the hand-off to the debrief.
- A therapy-only scene script (for people who do not want direct re-exposure) was drafted and then revised based on feedback from a psychologist.
- Post-session interview and Likert-scale questions were drafted, and the Posttraumatic Growth Inventory is being considered.
- A literature review was presented to the team on 11/6. Since it found very little research specific to VR exposure therapy, the focus shifted to deciding which VR features (e.g., eye/head direction) are worth building.

**Left to do:**
- write the exposure-scene script
- get the script reviewed by a psychologist
- confirm the IRB timeline and get approval
- recruit pilot participants and run test sessions (target around 10)
- analyze the interview and survey data

### 2. Environment and scene authoring
- The Clay Ave scene is built in **Unreal Engine 5.8** and stored in **Diversion**. Recent work includes optimized police cars, fog, nighttime lighting experiments, and a "VR Clinic" start lobby.
- The original source project for last semester's scene was recovered. It turned out to be a full Unreal project, and it lives on the git branch `origin/amanda`.
- Documentation of the scene-file format is in progress, along with a first automation script that builds a scene file from just a list of avatars and a dialogue script.
- A format for placing 3D objects in a scene (`public/environment.json`) is defined, and loading `.glb` objects at runtime has started.

**Left to do:**
- export the Unreal scene into the Babylon.js app
- populate the scene with cars, pedestrians, and props
- finish the scene-file documentation and the automation script
- build the lightweight authoring tool (Spring)
- decide whether to support more scenarios (team decision)

### 3. VR deployment
- A web build of the demo runs on GitHub Pages ([Kevin's demo](https://kevexperiences.github.io/PersonalScene/)).
- Research has started on hand tracking and on Unreal behavior trees for NPCs, both of which are Spring scope.

**Left to do:**
- get a full, stable build running on the Quest 3/3s (controllers, comfort, performance)
- re-tune the face/voice sync and check the frame rate on the headset
- add VR interaction (e.g., hand tracking) and NPC behavior (Spring)

### 4. Characters and animation
- Avatars: our characters come from the [valid-vrm-avatars](https://github.com/TLTMedia/valid-vrm-avatars) library, which has 210 ready-made avatars that were validated in a study for how people perceive their race/gender. As such, we pick avatars rather than building them from scratch.
- Facial animation: this works end to end.
  - A voice line goes through LAM Audio2Expression on a free Colab GPU (a single command), then through a mouth-correction step, and is then played back on the avatar.
  - Along the way, I fixed the long-standing delay between the mouth and the voice (the renderer was recompiling a shader at the start of each clip), and added a sync offset that can be tuned live.
  - A known limitation is that neither avatar has a tongue, so sounds like "th" and "l" cannot be shown.
- Idle animation:
  - I built a viewer and review tools for the 2,548-clip CMU motion-capture library, and fixed a conversion error that affected every clip.
  - The best idle clips so far are `77_02` and `113_21`.
  - I also researched generating motion from text instead (Text to VRMA with NVIDIA's ARDY model). However, this is paused for now, since it needs roughly 16 GB of free RAM and about 40 GB of disk space.
- Voice: QwenTTS can clone voices and generate lines offline, but it is not wired into the main pipeline yet.

**Left to do:**
- play the chosen idle clips on the avatars in the real scene
- make transitions between body clips smooth
- animate the officer character for the real demo
- wire QwenTTS into the pipeline for new voice lines
- fix the eye-blink issue on one avatar

### 5. Repo, pipeline, and coordination
- The new repo is set up with the Babylon.js app (`babylon-clay-scene/`), documented build steps, and a full write-up of the tool chain.
- Weekly meeting notes are kept, and tasks are tracked in Linear.

**Left to do:**
- build the validation tooling
- build the clinician trigger-softening menu
- clean up old branches and open pull requests
- keep docs, meeting notes, and Linear up to date

## Technology stack

The table below is a quick summary. For the complete technical overview of the project, including how each piece of software works, what goes in and out of it, and how they all connect, see [TECH_PIPELINE.md](TECH_PIPELINE.md).

| Area | Technology | Notes |
|---|---|---|
| Runtime (what ships) | **Babylon.js 8 + WebXR**, TypeScript, Vite | Runs in the browser on the headset. This is what gets deployed, not Unreal. |
| Headset | Meta Quest 3/3s | |
| Scene authoring | **Unreal Engine 5.8**, stored in **Diversion** | Used to build the scene, which is then meant to feed into Babylon.js. |
| Avatars | **VRM 1.0** models from valid-vrm-avatars (VALID dataset) | Come with ARKit-52 blend shapes. |
| Facial animation | **LAM Audio2Expression**, run on Google Colab | |
| Face standard | **ARKit-52** blend shapes | |
| Body/idle animation | **VRMA** clips (CMU motion-capture library), with Text to VRMA/ARDY researched | |
| Voice | **QwenTTS** | |
| Avatar/asset fixes | Blender, with the VRM add-on | |
| Tooling | Python (animation scripts), Node.js (viewers and review tools) | |
| Project tools | GitHub, Linear, Discord, Google Drive, Diversion | |

For the full step-by-step pipeline, including every converter script and file format, see [TECH_PIPELINE.md](TECH_PIPELINE.md).

## Getting started

1. Get access: ask the team lead to add you to the GitHub org (SBU-VRET), Linear, Discord, and the shared Google Drive. If you will be working on the scene, also ask for access to the Diversion repo.
2. Run the Babylon.js app:
   ```
   git clone https://github.com/SBU-VRET/VRET-Project.git
   cd VRET-Project/babylon-clay-scene
   npm install
   npm run dev
   ```
   Then open http://localhost:3000 and press **Play All** to watch the avatars talk.
3. Open the Unreal scene (only needed for the scene and VR tracks):
   a. Install Diversion Desktop and clone "VRET 5.8".
   b. Install **Unreal Engine 5.8** through the Epic Games Launcher (around 50–60 GB).
   c. Open `clay_ave_1.uproject`.

   A computer with a dedicated NVIDIA graphics card is strongly recommended, since Unreal runs quite slowly without one.
4. Read the following, in this order:
   a. this page
   b. the top-level [README](../README.md), for goals, the timeline, and decisions already made
   c. [FIRST_SCENE_FRAMING.md](FIRST_SCENE_FRAMING.md)
   d. [TECH_PIPELINE.md](TECH_PIPELINE.md), the complete technical overview of the project and how each piece of software works
   e. the docs for your track (listed below)

## Key docs by track

| Track | Start with |
|---|---|
| Clinical | [FIRST_SCENE_FRAMING.md](FIRST_SCENE_FRAMING.md), `team/jayden/PLAN.md` |
| Environment/scene | [TECH_PIPELINE.md](TECH_PIPELINE.md) stages 2 and 5, [EXISTING_MODELS.md](EXISTING_MODELS.md), `babylon-clay-scene/CREATING_A_SCENE.md` |
| VR deployment | [TECH_PIPELINE.md](TECH_PIPELINE.md) stage 6 ("Production parameters"), `babylon-clay-scene/README.md` |
| Characters/animation | `babylon-clay-scene/ANIMATION_PIPELINE.md`, [AUDIO2FACE_VS_AUDIO2EXPRESSION.md](AUDIO2FACE_VS_AUDIO2EXPRESSION.md), [QWENTTS.md](QWENTTS.md), `tools/vrma-viewer/README.md`, [TEXT_TO_VRMA_AND_ARDY.md](TEXT_TO_VRMA_AND_ARDY.md) |
| Repo/pipeline | [TECH_PIPELINE.md](TECH_PIPELINE.md) (including "Open questions"), `babylon-clay-scene/README.md` |

