import 'aframe'

export const AFRAME = window.AFRAME
export const THREE = AFRAME.THREE

// 各関節モデルの親エンティティに対する初期位置オフセット
export const joint_pos = {
  body_link0:{x:0,y:1,z:0},
  base_link_left:{x:0.03,y:0.697,z:0},
  base_link_right:{x:-0.03,y:0.697,z:0},
  link1_left:{x:0.062,y:0.0,z:0},
  link1_right:{x:-0.062,y:0.0,z:0},
  link2_left:{x:0.06,y:0.0,z:0},
  link2_right:{x:-0.06,y:0.0,z:0},
  link3_left:{x:0,y:-0.065,z:0},
  link3_right:{x:0,y:-0.065,z:0},
  link4_left:{x:0,y:-0.15375,z:0},
  link4_right:{x:0,y:-0.15375,z:0},
  link5_left:{x:0,y:-0.095,z:0},
  link5_right:{x:0,y:-0.095,z:0},
  link6_left:{x:0,y:-0.1205,z:0},
  link6_right:{x:0,y:-0.1205,z:0},
  gripper_base_left:{x:0,y:0,z:0.0205},
  gripper_base_right:{x:0,y:0,z:0.0205},
  finger_inner_left:{x:0.018,y:-0.068,z:-0.022},
  finger_inner_right:{x:0.018,y:-0.068,z:-0.022},
  finger_outer_left:{x:-0.018,y:-0.068,z:-0.022},
  finger_outer_right:{x:-0.018,y:-0.068,z:-0.022},
}

// A-Frame登録フラグと、回転計算に使う基本軸ベクトル
export const x_vec_base = new THREE.Vector3(1,0,0).normalize()
export const y_vec_base = new THREE.Vector3(0,1,0).normalize()
export const z_vec_base = new THREE.Vector3(0,0,1).normalize()
export const gripperIkLocalOffset = new THREE.Vector3(0, -0.07, -0.0205)
export const bodyOpacity = 0.1

// ジョイントのThree.jsオブジェクトと回転アニメーションの管理テーブル
export const object3D_map = {}
export const rotate_table = {}

// 左右腕ジョイントの名称と回転軸
export const rightArmJoints = [
  { name: 'link1_right', axis: x_vec_base },
  { name: 'link2_right', axis: z_vec_base },
  { name: 'link3_right', axis: y_vec_base },
  { name: 'link4_right', axis: x_vec_base },
  { name: 'link5_right', axis: y_vec_base },
  { name: 'link6_right', axis: x_vec_base },
  { name: 'gripper_base_right', axis: z_vec_base },
]
export const leftArmJoints = rightArmJoints.map(({ name, axis }) => ({
  name: name.replace('_right', '_left'),
  axis,
}))
const rightArmActuatedJoints = rightArmJoints.slice(0, -1)
export const rightArmJointNames = rightArmJoints.map(({ name }) => name)
export const leftArmJointNames = leftArmJoints.map(({ name }) => name)
const jointAngleLimits = {
  link2_left: { min: -10, max: 190 },
  link2_right: { min: -190, max: 10 },
  link6_left: { min: -50, max: 115 },
  link6_right: { min: -50, max: 115 },
  gripper_base_left: { min: -80, max: 80 },
  gripper_base_right: { min: -80, max: 80 },
}
export function constrainJointAngle(name, angle, preserveTurns = false) {
  const limits = jointAngleLimits[name]
  if (!limits) return normalize180(angle)

  if (name.startsWith('link2_') && !preserveTurns) {
    const normalizedAngle = normalize180(angle)
    const equivalentAngles = [normalizedAngle - 360, normalizedAngle, normalizedAngle + 360]
    angle = equivalentAngles.reduce((closest, candidate) => {
      const closestDistance = Math.max(limits.min - closest, 0, closest - limits.max)
      const candidateDistance = Math.max(limits.min - candidate, 0, candidate - limits.max)
      return candidateDistance < closestDistance ? candidate : closest
    })
  } else if (!preserveTurns) {
    angle = normalize180(angle)
  }
  return Math.max(limits.min, Math.min(limits.max, angle))
}
export const gripperRotationCorrection = new THREE.Quaternion().setFromEuler(
  new THREE.Euler(-0.90547681593465818450801077069189, Math.PI, 0, 'ZYX'),
)
function createArmVrState(joints) {
  return {
    inVr: false,
    active: false,
    angles: Object.fromEntries(joints.map(({ name }) => [name, 0])),
    positionOffset: new THREE.Vector3(),
    rotationOffset: new THREE.Quaternion(),
    gripLevel: 0,
    lastSyncTime: 0,
  }
}
export const rightArmVr = createArmVrState(rightArmJoints)
export const leftArmVr = createArmVrState(leftArmJoints)
export const armControlSync = { right: () => {}, left: () => {} }

// 通常制御時の関節移動速度と、ジョイントごとの移動上限
let target_move_distance = 0
const target_move_speed = (1000 / 0.5)
const max_move_unit = {
  body_link0:(1/500),
  base_link_left:(1/500),
  base_link_right:(1/500),
  link1_left:(1/500),
  link1_right:(1/500),
  link2_left:(1/500),
  link2_right:(1/500),
  link3_left:(1/500),
  link3_right:(1/500),
  link4_left:(1/500),
  link4_right:(1/500),
  link5_left:(1/500),
  link5_right:(1/500),
  link6_left:(1/500),
  link6_right:(1/500),
  gripper_base_left:(1/500),
  gripper_base_right:(1/500),
  finger_inner_left:(1/500),
  finger_inner_right:(1/500),
  finger_outer_left:(1/500),
  finger_outer_right:(1/500),
}

// 逆運動学のヤコビ行列計算で使う、ガウスの消去法による連立一次方程式の解法
function solveLinearSystem(matrix, vector) {
  const size = vector.length
  const augmented = matrix.map((row, index) => [...row, vector[index]])

  for (let column = 0; column < size; column += 1) {
    let pivot = column
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivot][column])) {
        pivot = row
      }
    }
    if (Math.abs(augmented[pivot][column]) < 1e-10) {
      return Array(size).fill(0)
    }
    const pivotRow = augmented[column]
    augmented[column] = augmented[pivot]
    augmented[pivot] = pivotRow

    const divisor = augmented[column][column]
    for (let entry = column; entry <= size; entry += 1) {
      augmented[column][entry] /= divisor
    }
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue
      const factor = augmented[row][column]
      for (let entry = column; entry <= size; entry += 1) {
        augmented[row][entry] -= factor * augmented[column][entry]
      }
    }
  }
  return augmented.map((row) => row[size])
}

// glTFメッシュの境界箱を集める（子のジョイント配下は別ジョイントとして扱う）
function collectArmCollisionMeshes(roots) {
  const mappedObjects = new Set(Object.values(object3D_map))
  const meshes = []
  const visit = (object, root) => {
    if (object !== root && mappedObjects.has(object)) return
    if (object.isMesh && object.geometry) {
      if (!object.geometry.boundingBox) object.geometry.computeBoundingBox()
      meshes.push(object)
    }
    object.children.forEach((child) => visit(child, root))
  }
  roots.forEach((root) => {
    if (root) visit(root, root)
  })
  return meshes
}

// 腕と胴体または反対側の腕のメッシュ境界箱の重なり量を算出する
function getArmCollisionScore(armMeshes, torsoMeshes, otherArmMeshes, armBounds, torsoBounds, otherArmBounds) {
  object3D_map.body_link0.updateWorldMatrix(true, true)
  torsoMeshes.forEach((mesh, index) =>
    torsoBounds[index].copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld),
  )
  otherArmMeshes.forEach((mesh, index) =>
    otherArmBounds[index].copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld),
  )
  let score = 0
  for (let armIndex = 0; armIndex < armMeshes.length; armIndex += 1) {
    const armMesh = armMeshes[armIndex]
    const armBound = armBounds[armIndex]
    armBound.copy(armMesh.geometry.boundingBox).applyMatrix4(armMesh.matrixWorld)
    for (let targetIndex = 0; targetIndex < torsoBounds.length + otherArmBounds.length; targetIndex += 1) {
      const otherBound = targetIndex < torsoBounds.length
        ? torsoBounds[targetIndex]
        : otherArmBounds[targetIndex - torsoBounds.length]
      if (!armBound.intersectsBox(otherBound)) continue
      const overlapX = Math.min(armBound.max.x, otherBound.max.x) - Math.max(armBound.min.x, otherBound.min.x)
      const overlapY = Math.min(armBound.max.y, otherBound.max.y) - Math.max(armBound.min.y, otherBound.min.y)
      const overlapZ = Math.min(armBound.max.z, otherBound.max.z) - Math.max(armBound.min.z, otherBound.min.z)
      score += overlapX * overlapY * overlapZ
    }
  }
  return score
}

// グリッパーの位置とワールド姿勢を同時に合わせるダンピング付きIK
export function updateArmIk(armJoints, armVr, targetPosition, targetRotation, deltaSeconds) {
  // 対象腕とエンドエフェクターの識別・参照を取得する
  const link4Name = armJoints.find(({ name }) => name.startsWith('link4_')).name
  const side = armJoints[0].name.endsWith('_left') ? 'left' : 'right'
  const endEffector = object3D_map[armJoints[armJoints.length - 1].name]
  if (!endEffector || armJoints.some(({ name }) => !object3D_map[name])) {
    return false
  }

  // 対象腕・胴体・反対側腕の衝突判定用メッシュとバウンドを準備する
  const armMeshes = collectArmCollisionMeshes([
    object3D_map[`link5_${side}`],
    object3D_map[`link6_${side}`],
    object3D_map[`gripper_base_${side}`],
    object3D_map[`finger_inner_${side}`],
    object3D_map[`finger_outer_${side}`],
  ])
  const torsoMeshes = collectArmCollisionMeshes([object3D_map.body_link0])
  const otherSide = side === 'left' ? 'right' : 'left'
  const otherArmMeshes = collectArmCollisionMeshes([
    object3D_map[`link5_${otherSide}`],
    object3D_map[`link6_${otherSide}`],
    object3D_map[`gripper_base_${otherSide}`],
    object3D_map[`finger_inner_${otherSide}`],
    object3D_map[`finger_outer_${otherSide}`],
  ])
  const armBounds = armMeshes.map(() => new THREE.Box3())
  const torsoBounds = torsoMeshes.map(() => new THREE.Box3())
  const otherArmBounds = otherArmMeshes.map(() => new THREE.Box3())

  // グリップの代表位置をワールド座標から計算する
  const getEndPosition = () => endEffector.getWorldPosition(new THREE.Vector3()).add(
    gripperIkLocalOffset.clone().applyQuaternion(
      endEffector.getWorldQuaternion(new THREE.Quaternion()),
    ),
  )

  // IK計算の反復回数、ダンピング、速度制限などのパラメータを設定する
  const damping = 0.1
  const iterations = 5
  const maxJointSpeed = Math.PI * 2
  const orientationWeight = 0.165
  const frameTime = Number.isFinite(deltaSeconds) && deltaSeconds > 0
    ? Math.max(1 / 120, Math.min(deltaSeconds, 1 / 20))
    : 1 / 60
  const stepLimit = maxJointSpeed * frameTime / iterations
  const allJointIndices = armJoints.map((_, index) => index)
  const link4Index = armJoints.findIndex(({ name }) => name === link4Name)

  // 選択したジョイント集合に対してダンピング付き最小二乗で角度変化を求める
  const solveJointSteps = (jacobian, error, jointIndices) => {
    const taskDimensions = error.length
    const normalMatrix = Array.from({ length: taskDimensions }, (_, row) =>
      Array.from({ length: taskDimensions }, (_, column) => {
        let value = row === column ? damping * damping : 0
        for (const jointIndex of jointIndices) {
          value += jacobian[row][jointIndex] * jacobian[column][jointIndex]
        }
        return value
      }),
    )
    const correction = solveLinearSystem(normalMatrix, error)
    const steps = Array(armJoints.length).fill(0)
    for (const jointIndex of jointIndices) {
      steps[jointIndex] = Math.max(-stepLimit, Math.min(stepLimit,
        jacobian.reduce((sum, row, rowIndex) => sum + row[jointIndex] * correction[rowIndex], 0)))
    }
    return steps
  }

  // IK誤差が関節ステップ後にどれだけ残るかを計算する
  const residualMagnitude = (jacobian, error, steps) => Math.hypot(
    ...error.map((value, row) =>
      value - jacobian[row].reduce((sum, derivative, index) => sum + derivative * steps[index], 0)),
  )

  // 位置と姿勢の目標誤差を反復的に減らす
  for (let iteration = 0; iteration < iterations; iteration += 1) {
    object3D_map.body_link0.updateWorldMatrix(true, true)
    const endPosition = getEndPosition()
    const endRotation = endEffector.getWorldQuaternion(new THREE.Quaternion())

    // 現在姿勢と目標姿勢との差を位置誤差・クォータニオン誤差として求める
    const positionError = targetPosition.clone().sub(endPosition)
    const rotationError = targetRotation.clone().multiply(endRotation.invert()).normalize()
    if (rotationError.w < 0) {
      rotationError.set(-rotationError.x, -rotationError.y, -rotationError.z, -rotationError.w)
    }
    const halfAngleSin = Math.hypot(rotationError.x, rotationError.y, rotationError.z)
    const rotationScale = halfAngleSin > 1e-8
      ? 2 * Math.atan2(halfAngleSin, rotationError.w) / halfAngleSin
      : 2
    const error = [
      positionError.x, positionError.y, positionError.z,
      rotationError.x * rotationScale * orientationWeight,
      rotationError.y * rotationScale * orientationWeight,
      rotationError.z * rotationScale * orientationWeight,
    ]

    // 各ジョイント軸による位置・姿勢へのヤコビアンを計算する
    const jacobian = Array.from({ length: 6 }, () => Array(armJoints.length).fill(0))
    for (let jointIndex = 0; jointIndex < armJoints.length; jointIndex += 1) {
      const { name, axis } = armJoints[jointIndex]
      const joint = object3D_map[name]
      const jointPosition = joint.getWorldPosition(new THREE.Vector3())
      const worldAxis = axis.clone().applyQuaternion(joint.getWorldQuaternion(new THREE.Quaternion())).normalize()
      const linear = worldAxis.clone().cross(endPosition.clone().sub(jointPosition))
      jacobian[0][jointIndex] = linear.x
      jacobian[1][jointIndex] = linear.y
      jacobian[2][jointIndex] = linear.z
      jacobian[3][jointIndex] = worldAxis.x * orientationWeight
      jacobian[4][jointIndex] = worldAxis.y * orientationWeight
      jacobian[5][jointIndex] = worldAxis.z * orientationWeight
    }

    // 全ジョイントの初期ステップをIKソルバーで計算する
    const steps = solveJointSteps(jacobian, error, allJointIndices)

    // link4を負角度寄りに保つため、必要な場合はそのジョイントを優先して補正する
    const link4Angle = armVr.angles[link4Name]
    const preferredNegativeStep = link4Angle > 0
      ? Math.max(-stepLimit, -toRadian(link4Angle))
      : link4Angle === 0
        ? -Math.min(stepLimit, toRadian(1))
        : Math.min(0, steps[link4Index])
    if (preferredNegativeStep < steps[link4Index]) {
      const link4Step = Math.max(toRadian(-140 - link4Angle), preferredNegativeStep)
      const remainingError = error.map((value, row) => value - jacobian[row][link4Index] * link4Step)
      const freeJointIndices = allJointIndices.filter((index) => index !== link4Index)
      const adjustedSteps = solveJointSteps(jacobian, remainingError, freeJointIndices)
      adjustedSteps[link4Index] = link4Step
      if (residualMagnitude(jacobian, error, adjustedSteps) <=
          residualMagnitude(jacobian, error, steps) + 0.002) {
        for (let jointIndex = 0; jointIndex < steps.length; jointIndex += 1) {
          steps[jointIndex] = adjustedSteps[jointIndex]
        }
      }
    }

    // link4の角度が可動範囲を超える場合、範囲内に制限して残りのジョイントを再調整する
    const nextLink4Angle = link4Angle + toAngle(steps[link4Index])
    if (nextLink4Angle < -140 || nextLink4Angle > 50) {
      const boundedAngle = Math.max(-140, Math.min(50, nextLink4Angle))
      const link4Step = toRadian(boundedAngle - link4Angle)
      const remainingError = error.map((value, row) => value - jacobian[row][link4Index] * link4Step)
      const freeJointIndices = allJointIndices.filter((index) => index !== link4Index)
      const adjustedSteps = solveJointSteps(jacobian, remainingError, freeJointIndices)
      adjustedSteps[link4Index] = link4Step
      for (let jointIndex = 0; jointIndex < steps.length; jointIndex += 1) {
        steps[jointIndex] = adjustedSteps[jointIndex]
      }
    }

    // 計算したステップを角度へ変換し、各ジョイントの可動範囲を適用する
    const previousAngles = Object.fromEntries(armJoints.map(({ name }) => [name, armVr.angles[name]]))
    const applySteps = (scale) => {
      for (let jointIndex = 0; jointIndex < armJoints.length; jointIndex += 1) {
        const { name, axis } = armJoints[jointIndex]
        const nextAngle = previousAngles[name] + toAngle(steps[jointIndex] * scale)
        armVr.angles[name] = name === link4Name
          ? Math.max(-140, Math.min(50, nextAngle))
          : constrainJointAngle(name, nextAngle, name.startsWith('link2_'))
        object3D_map[name].quaternion.setFromAxisAngle(axis, toRadian(armVr.angles[name]))  //VRモードでジョイントを回す場所
      }
    }

    // 衝突スコアを確認し、衝突が増えるステップは縮小または不適用にする
    const startingCollisionScore = getArmCollisionScore(
      armMeshes, torsoMeshes, otherArmMeshes, armBounds, torsoBounds, otherArmBounds,
    )
    let stepScale = 1
    let accepted = false
    for (let attempt = 0; attempt < 8; attempt += 1) {
      applySteps(stepScale)
      const candidateCollisionScore = getArmCollisionScore(
        armMeshes, torsoMeshes, otherArmMeshes, armBounds, torsoBounds, otherArmBounds,
      )
      if (candidateCollisionScore <= startingCollisionScore + 1e-9) {
        accepted = true
        break
      }
      stepScale *= 0.5
    }
    if (!accepted) {
      applySteps(0)
    }
  }
  return true
}

// グリップレベルに応じて内外フィンガーを開閉する
export function setArmGripperLevel(side, armVr, level) {
  armVr.gripLevel = Math.max(0, Math.min(1, level))
  const openAmount = 1 - armVr.gripLevel
  const innerFinger = object3D_map[`finger_inner_${side}`]
  const outerFinger = object3D_map[`finger_outer_${side}`]
  if (innerFinger) {
    innerFinger.quaternion.setFromAxisAngle(
      z_vec_base,
      toRadian(openAmount * 30),
    )
  }
  if (outerFinger) {
    outerFinger.quaternion.setFromAxisAngle(
      z_vec_base,
      toRadian(openAmount * -30),
    )
  }
}

// IK状態をReact側の各ジョイント角度へ同期する
export function syncArmState(armVr, syncControls) {
  syncControls(armVr.angles, armVr.gripLevel)
  armVr.lastSyncTime = performance.now()
}



// 各ジョイントを目標クォータニオンへ時間補間しながら回転する
export function updateRotation(){
  const joint_keys = Object.keys(rotate_table)
  const key_num = joint_keys.length
  for (let i = 0; i < key_num; i = i + 1) {
    const key = joint_keys[i]
    if ((rightArmVr.active && rightArmJointNames.includes(key)) ||
        (leftArmVr.active && leftArmJointNames.includes(key))) {
      delete rotate_table[key]
      continue
    }
    if ((rightArmVr.inVr && (key === 'finger_inner_right' || key === 'finger_outer_right')) ||
        (leftArmVr.inVr && (key === 'finger_inner_left' || key === 'finger_outer_left'))) {
      delete rotate_table[key]
      continue
    }
    const current_object3D = object3D_map[key]
    if (current_object3D !== undefined) {
      const current_data = rotate_table[key]
      if (current_data.first) {
        current_data.first = false
        current_data.starttime = performance.now()
        current_data.start_quaternion = current_object3D.quaternion.clone()
        const move_time_1 = target_move_distance * target_move_speed
        const wk_euler = new THREE.Quaternion().angleTo(
          current_data.start_quaternion.clone().invert().multiply(current_data.end_quaternion))
        const move_time_2 = (Math.abs(toAngle(wk_euler)) * max_move_unit[key]) * 1000
        current_data.move_time = Math.max(move_time_1, move_time_2)
        current_data.endtime = current_data.starttime + current_data.move_time
      }
      const current_time = performance.now()
      if (current_time < current_data.endtime) {
        const elapsed_time = current_time - current_data.starttime
        current_object3D.quaternion.slerpQuaternions(
          current_data.start_quaternion, current_data.end_quaternion, (elapsed_time / current_data.move_time))
      }else{
        current_object3D.quaternion.copy(current_data.end_quaternion)
        delete rotate_table[key]
      }
    }
  }
}

// 角度を[-180, 180]度へ正規化するユーティリティ群
export const normalize180 = (angle)=>{
  if(Math.abs(angle) === 180){
    return angle
  }
  return ((angle + 180) % 360 + 360) % 360 - 180
}
export const toAngle = (radian)=>{
  return normalize180(radian*(180/Math.PI))
}
export const toRadian = (angle)=>{
  return normalize180(angle)*(Math.PI/180)
}
