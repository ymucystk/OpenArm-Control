import {
  AFRAME,
  armControlSync,
  bodyOpacity,
  constrainJointAngle,
  gripperIkLocalOffset,
  gripperRotationCorrection,
  joint_pos,
  leftArmJoints,
  leftArmVr,
  normalize180,
  object3D_map,
  rightArmJoints,
  rightArmVr,
  rotate_table,
  setArmGripperLevel,
  syncArmState,
  THREE,
  toAngle,
  toRadian,
  updateArmIk,
  updateRotation,
} from './robot-engine.js'

let registered = false

export function registerRobotComponents({ set_c_pos_y, set_update, set_rendered, setVrMode }) {
  if(!registered){
    registered = true
    set_rendered(true)
    console.log('set_rendered')
    set_update((v)=>v=v+1)

    AFRAME.registerComponent('obj-id', {
      // A-Frameモデル要素をジョイント名とThree.jsオブジェクトへ紐づける
      schema: {type: 'string', default: ''},
      init: function () {
        console.log(this.data)
        const applyRobotTransparency = () => {
          const modelRoot = this.el.getObject3D('mesh')
          if (!modelRoot) return
          modelRoot.traverse((object) => {
            if (!object.isMesh) return
            const materials = Array.isArray(object.material) ? object.material : [object.material]
            materials.forEach((material) => {
              if (!material) return
              const isOpaquePart = this.data.startsWith('gripper_base_') || this.data.startsWith('finger_')
              material.transparent = !isOpaquePart
              material.opacity = isOpaquePart ? 1 : bodyOpacity
              material.depthWrite = isOpaquePart
              material.needsUpdate = true
            })
          })
        }
        this.applyRobotTransparency = applyRobotTransparency
        this.el.addEventListener('model-loaded', applyRobotTransparency)
        applyRobotTransparency()
        if(Object.hasOwn(object3D_map,this.data)){
          object3D_map[this.data] = this.el.object3D
          const wk = joint_pos[this.data]
          this.el.object3D.position.set(wk.x, wk.y, wk.z)
        }else{
          object3D_map[this.data] = this.el.object3D
          const wk = joint_pos[this.data]
          this.el.object3D.position.set(wk.x, wk.y, wk.z)
        }
      },
      remove: function () {
        if (this.applyRobotTransparency) {
          this.el.removeEventListener('model-loaded', this.applyRobotTransparency)
        }
        if(Object.hasOwn(object3D_map,this.data)){
          object3D_map[this.data] = this.el.object3D
          const wk = joint_pos[this.data]
          this.el.object3D.position.set(wk.x, wk.y, wk.z)
        }else{
          object3D_map[this.data] = this.el.object3D
          const wk = joint_pos[this.data]
          this.el.object3D.position.set(wk.x, wk.y, wk.z)
        }
      },
      tick: function (t) {
        updateRotation()
        set_update((v)=>v=v+1)
      }
    });

    // シーン初期化用コンポーネント
    AFRAME.registerComponent('scene', {
      schema: { type: 'string', default: '' },
      init: function () {
        console.log('scene init')
      }
    });

    // 左右のVRコントローラーで各腕のIKを制御し、グリップ入力で指を開閉する
    AFRAME.registerComponent('arm-vr-control', {
      init: function () {
        this.previousTrigger = { left: false, right: false }
        this.rig = null
        this.vrActive = false
      },
      tick: function (time, timeDelta) {
        // WebXRセッションから現在のシーンとXRレンダラーを取得する
        const scene = this.el
        const xr = scene.renderer && scene.renderer.xr
        const session = xr && xr.getSession()
        
        // VRセッション外ではカメラ高さとVRモードを通常状態に戻し、腕の制御を解除する
        if (!session) {
          if (this.vrActive) {
            set_c_pos_y(1.4)
            this.vrActive = false
          }
          setVrMode(false)
          for (const [armVr, syncControls] of [
            [leftArmVr, armControlSync.left],
            [rightArmVr, armControlSync.right],
          ]) {
            if (armVr.active || armVr.inVr) {
              armVr.active = false
              armVr.inVr = false
              syncArmState(armVr, syncControls)
            }
          }
          this.previousTrigger.left = false
          this.previousTrigger.right = false
          return
        }

        // VRセッション中はカメラ高さと左右の腕・VRモードを有効化する
        if (!this.vrActive) {
          set_c_pos_y(1)
          this.vrActive = true
        }
        setVrMode(true)
        leftArmVr.inVr = true
        rightArmVr.inVr = true
        
        // 左右のコントローラー入力と現在のXRポーズを取得する
        const sources = Array.from(session.inputSources)
        const frame = scene.frame || xr.getFrame()
        const referenceSpace = xr.getReferenceSpace()
        
        // 各腕ごとにトリガー、グリップ、コントローラー姿勢からIK制御を行う
        const processArmInput = (side, armVr, armJoints, inputSource, syncControls) => {
          // 対応するコントローラーがない場合は腕のVR制御とトリガー状態を解除する
          if (!inputSource) {
            if (armVr.active) {
              armVr.active = false
              syncArmState(armVr, syncControls)
            }
            this.previousTrigger[side] = false
            return
          }

          // ゲームパッドのトリガーとグリップ入力から指の開閉量を算出する
          const buttons = inputSource.gamepad && inputSource.gamepad.buttons
          const triggerButton = buttons && buttons[0]
          const gripButton = buttons && buttons[1]
          const triggerPressed = Boolean(triggerButton && (triggerButton.pressed || triggerButton.value > 0.5))
          const gripLevel = gripButton && Number.isFinite(gripButton.value)
            ? Math.max(0, Math.min(1, gripButton.value))
            : Number(Boolean(gripButton && gripButton.pressed))
          const gripChanged = Math.abs(gripLevel - armVr.gripLevel) > 0.001
          setArmGripperLevel(side, armVr, gripLevel)

          // トリガーが離されている間は腕のアクティブ状態を解除する
          if (!triggerPressed) {
            if (armVr.active) {
              armVr.active = false
              syncArmState(armVr, syncControls)
            }
            this.previousTrigger[side] = false
            return
          }

          // コントローラーのグリップ位置と姿勢を取得し、シーン座標系へ変換する
          const gripPose = inputSource.gripSpace && frame && referenceSpace
            ? frame.getPose(inputSource.gripSpace, referenceSpace)
            : null
          if (!gripPose) return

          if (!this.rig) {
            this.rig = scene.querySelector('#rig')
            if (!this.rig) return
          }
          this.rig.object3D.updateWorldMatrix(true, false)
          const rigRotation = this.rig.object3D.getWorldQuaternion(new THREE.Quaternion())
          const controllerPosition = new THREE.Vector3(
            gripPose.transform.position.x,
            gripPose.transform.position.y,
            gripPose.transform.position.z,
          ).applyMatrix4(this.rig.object3D.matrixWorld)
          const controllerRotation = new THREE.Quaternion(
            gripPose.transform.orientation.x,
            gripPose.transform.orientation.y,
            gripPose.transform.orientation.z,
            gripPose.transform.orientation.w,
          ).premultiply(rigRotation)

          // トリガーを初回押下したときは現在の腕姿勢を基準オフセットとして保存する
          if (!armVr.active || !this.previousTrigger[side]) {
            if (armJoints.some(({ name }) => !object3D_map[name])) return
            const gripperBase = object3D_map[`gripper_base_${side}`]
            object3D_map.body_link0.updateWorldMatrix(true, true)
            const gripperPosition = gripperBase.getWorldPosition(new THREE.Vector3())
            const gripperRotation = gripperBase.getWorldQuaternion(new THREE.Quaternion())
            const gripperVector = gripperIkLocalOffset.clone()
              .applyQuaternion(gripperRotation)
            const endPosition = gripperPosition.clone().add(gripperVector)
            const link4Name = `link4_${side}`
            armJoints.forEach(({ name, axis }) => {
              const quaternion = object3D_map[name].quaternion
              const projection = quaternion.x * axis.x + quaternion.y * axis.y + quaternion.z * axis.z
              const angle = normalize180(toAngle(2 * Math.atan2(projection, quaternion.w)))
              armVr.angles[name] = name === link4Name
                ? Math.max(-140, Math.min(50, angle))
                : constrainJointAngle(name, angle)
              object3D_map[name].quaternion.setFromAxisAngle(axis, toRadian(armVr.angles[name]))
              delete rotate_table[name]
            })
            armVr.positionOffset.copy(endPosition.sub(controllerPosition))
            const targetRotationAtTrigger = controllerRotation.clone().multiply(gripperRotationCorrection)
            armVr.rotationOffset
              .copy(gripperRotation)
              .multiply(targetRotationAtTrigger.clone().invert())
            armVr.active = true
          }

          // コントローラーの現在位置・姿勢にオフセットを加え、腕のIKを更新する
          const targetPosition = controllerPosition.clone().add(armVr.positionOffset)
          const targetRotation = armVr.rotationOffset.clone().multiply(
            controllerRotation.clone().multiply(gripperRotationCorrection),
          )
          const ikUpdated = updateArmIk(armJoints, armVr, targetPosition, targetRotation, timeDelta / 1000)
          // IKまたはグリップ状態に変化があり、前回同期から一定時間経過している場合に表示を同期する
          if ((ikUpdated || gripChanged) && performance.now() - armVr.lastSyncTime > 100) {
            syncArmState(armVr, syncControls)
          }
          this.previousTrigger[side] = true
        }

        // 左右のコントローラー入力をそれぞれの腕制御へ渡す
        const leftInput = sources.find((source) => source.handedness === 'left')
        const rightInput = sources.find((source) => source.handedness === 'right')
        processArmInput('left', leftArmVr, leftArmJoints, leftInput, armControlSync.left)
        processArmInput('right', rightArmVr, rightArmJoints, rightInput, armControlSync.right)
      },
    })
  }
}
