"use client";
// Reactの状態とロボット制御モジュールを読み込む
import * as React from 'react'
import Controller from './controller.js'
import {
  armControlSync,
  rotate_table,
  THREE,
  toRadian,
  x_vec_base,
  y_vec_base,
  z_vec_base,
} from './robot-engine.js'
import { registerRobotComponents } from './robot-aframe-components.js'
import { Assets, Robot_data } from './robot-scene.js'

// 通常のReact状態更新では遅いケース向けに、現在値と更新関数を参照で保持するカスタムフック
function useRefState(initialValue=undefined) {
  const ref0 = React.useRef(initialValue);
  const ref1 = React.useRef(initialValue);
  const reftbl = [ref0,ref1]
  const idx = React.useRef(0);
  const rtnval = React.useRef(reftbl[idx.current].current);
  const prevrtnval = React.useRef(reftbl[idx.current].current);
  function setValue(arg){
    const newidx = idx.current===0?1:0
    if (typeof arg === 'function') {
      reftbl[newidx].current = arg(reftbl[idx.current].current)
    }else{
      reftbl[newidx].current = arg
    }
    rtnval.current = reftbl[newidx].current
    prevrtnval.current = reftbl[idx.current].current
    idx.current = newidx
  }
  return [rtnval.current, setValue, rtnval, prevrtnval.current];
}

// Homeコンポーネント本体。ロボット状態、A-Frameシーン、コントローラーを統合する
export default function Home(props) {
  // 再描画用フラグと各モデル要素の表示制御用refを保持
  const [update, set_update] = React.useState(0)
  const [rendered,set_rendered] = useRefState(false)
  // VRモードの有効状態をReactへ同期し、画面上の操作パネル表示を切り替える
  const [vrMode, setVrMode] = React.useState(false)

  // 左右腕・胴体・グリップ各ジョイントの角度状態
  const [body_link0_rotate, set_body_link0_rotate ] = useRefState(0)
  const [base_link_left_rotate, set_base_link_left_rotate ] = useRefState(0)
  const [base_link_right_rotate, set_base_link_right_rotate ] = useRefState(0)
  const [link1_left_rotate, set_link1_left_rotate ] = useRefState(0)
  const [link1_right_rotate, set_link1_right_rotate ] = useRefState(0)
  const [link2_left_rotate, set_link2_left_rotate ] = useRefState(0)
  const [link2_right_rotate, set_link2_right_rotate ] = useRefState(0)
  const [link3_left_rotate, set_link3_left_rotate ] = useRefState(0)
  const [link3_right_rotate, set_link3_right_rotate ] = useRefState(0)
  const [link4_left_rotate, set_link4_left_rotate ] = useRefState(-90)
  const [link4_right_rotate, set_link4_right_rotate ] = useRefState(-90)
  const [link5_left_rotate, set_link5_left_rotate ] = useRefState(0)
  const [link5_right_rotate, set_link5_right_rotate ] = useRefState(0)
  const [link6_left_rotate, set_link6_left_rotate ] = useRefState(0)
  const [link6_right_rotate, set_link6_right_rotate ] = useRefState(0)
  const [gripper_base_left_rotate, set_gripper_base_left_rotate ] = useRefState(0)
  const [gripper_base_right_rotate, set_gripper_base_right_rotate ] = useRefState(0)
  const [finger_inner_left_rotate, set_finger_inner_left_rotate ] = useRefState(30)
  const [finger_inner_right_rotate, set_finger_inner_right_rotate ] = useRefState(30)
  const [finger_outer_left_rotate, set_finger_outer_left_rotate ] = useRefState(-30)
  const [finger_outer_right_rotate, set_finger_outer_right_rotate ] = useRefState(-30)

  // VR制御で変更した左右腕角度をReact状態へ反映する
  React.useEffect(() => {
    armControlSync.right = (angles, gripLevel) => {
      set_link1_right_rotate(angles.link1_right)
      set_link2_right_rotate(angles.link2_right)
      set_link3_right_rotate(angles.link3_right)
      set_link4_right_rotate(angles.link4_right)
      set_link5_right_rotate(angles.link5_right)
      set_link6_right_rotate(angles.link6_right)
      set_gripper_base_right_rotate(angles.gripper_base_right)
      const openAmount = 1 - gripLevel
      set_finger_inner_right_rotate(openAmount * 30)
      set_finger_outer_right_rotate(openAmount * -30)
    }
    armControlSync.left = (angles, gripLevel) => {
      set_link1_left_rotate(angles.link1_left)
      set_link2_left_rotate(angles.link2_left)
      set_link3_left_rotate(angles.link3_left)
      set_link4_left_rotate(angles.link4_left)
      set_link5_left_rotate(angles.link5_left)
      set_link6_left_rotate(angles.link6_left)
      set_gripper_base_left_rotate(angles.gripper_base_left)
      const openAmount = 1 - gripLevel
      set_finger_inner_left_rotate(openAmount * 30)
      set_finger_outer_left_rotate(openAmount * -30)
    }
    return () => {
      armControlSync.right = () => {}
      armControlSync.left = () => {}
    }
  }, [])

  // カメラリグの位置と回転状態
  const [c_pos_x,set_c_pos_x] = useRefState(0)
  const [c_pos_y,set_c_pos_y] = useRefState(1.4)
  const [c_pos_z,set_c_pos_z] = useRefState(-0.6)
  const [c_deg_x,set_c_deg_x] = useRefState(0)
  const [c_deg_y,set_c_deg_y] = useRefState(180)
  const [c_deg_z,set_c_deg_z] = useRefState(0)

  // 軸と角度からクォータニオンを生成するヘルパー
  const makeQuaternion = (axis,angle)=>new THREE.Quaternion().setFromAxisAngle(axis,toRadian(angle))

  // 関節角度の変更を回転アニメーションテーブルへ登録する
  // 胴体と左右ベースジョイント
  React.useEffect(() => {
    rotate_table.body_link0 = { end_quaternion: makeQuaternion(y_vec_base, body_link0_rotate), first: true }
  },[body_link0_rotate])

  React.useEffect(() => {
    rotate_table.base_link_left = { end_quaternion: makeQuaternion(z_vec_base, base_link_left_rotate), first: true }
  },[base_link_left_rotate])

  React.useEffect(() => {
    rotate_table.base_link_right = { end_quaternion: makeQuaternion(z_vec_base, base_link_right_rotate), first: true }
  },[base_link_right_rotate])

  // 左右腕ジョイント（左右交互に回転アニメーションを登録）
  React.useEffect(() => {
    rotate_table.link1_left = { end_quaternion: makeQuaternion(x_vec_base, link1_left_rotate), first: true }
  },[link1_left_rotate])

  React.useEffect(() => {
    rotate_table.link1_right = { end_quaternion: makeQuaternion(x_vec_base, link1_right_rotate), first: true }
  },[link1_right_rotate])

  React.useEffect(() => {
    rotate_table.link2_left = { end_quaternion: makeQuaternion(z_vec_base, link2_left_rotate), first: true }
  },[link2_left_rotate])

  React.useEffect(() => {
    rotate_table.link2_right = { end_quaternion: makeQuaternion(z_vec_base, link2_right_rotate), first: true }
  },[link2_right_rotate])

  React.useEffect(() => {
    rotate_table.link3_left = { end_quaternion: makeQuaternion(y_vec_base, link3_left_rotate), first: true }
  },[link3_left_rotate])

  React.useEffect(() => {
    rotate_table.link3_right = { end_quaternion: makeQuaternion(y_vec_base, link3_right_rotate), first: true }
  },[link3_right_rotate])

  React.useEffect(() => {
    rotate_table.link4_left = { end_quaternion: makeQuaternion(x_vec_base, link4_left_rotate), first: true }
  },[link4_left_rotate])

  React.useEffect(() => {
    rotate_table.link4_right = { end_quaternion: makeQuaternion(x_vec_base, link4_right_rotate), first: true }
  },[link4_right_rotate])

  React.useEffect(() => {
    rotate_table.link5_left = { end_quaternion: makeQuaternion(y_vec_base, link5_left_rotate), first: true }
  },[link5_left_rotate])

  React.useEffect(() => {
    rotate_table.link5_right = { end_quaternion: makeQuaternion(y_vec_base, link5_right_rotate), first: true }
  },[link5_right_rotate])

  React.useEffect(() => {
    rotate_table.link6_left = { end_quaternion: makeQuaternion(x_vec_base, link6_left_rotate), first: true }
  },[link6_left_rotate])

  // リンク6右ジョイント
  React.useEffect(() => {
    rotate_table.link6_right = { end_quaternion: makeQuaternion(x_vec_base, link6_right_rotate), first: true }
  },[link6_right_rotate])

  // 左右グリップベースジョイント
  React.useEffect(() => {
    rotate_table.gripper_base_left = { end_quaternion: makeQuaternion(z_vec_base, gripper_base_left_rotate), first: true }
  },[gripper_base_left_rotate])

  React.useEffect(() => {
    rotate_table.gripper_base_right = { end_quaternion: makeQuaternion(z_vec_base, gripper_base_right_rotate), first: true }
  },[gripper_base_right_rotate])

  React.useEffect(() => {
    rotate_table.finger_inner_left = { end_quaternion: makeQuaternion(z_vec_base, finger_inner_left_rotate), first: true }
  },[finger_inner_left_rotate])

  React.useEffect(() => {
    rotate_table.finger_inner_right = { end_quaternion: makeQuaternion(z_vec_base, finger_inner_right_rotate), first: true }
  },[finger_inner_right_rotate])

  React.useEffect(() => {
    rotate_table.finger_outer_left = { end_quaternion: makeQuaternion(z_vec_base, finger_outer_left_rotate), first: true }
  },[finger_outer_left_rotate])

  // 左右フィンガージョイント
  React.useEffect(() => {
    rotate_table.finger_outer_right = { end_quaternion: makeQuaternion(z_vec_base, finger_outer_right_rotate), first: true }
  },[finger_outer_right_rotate])

  // A-Frameコンポーネントを一度だけ登録し、Reactの状態と接続する
  React.useEffect(() => {
    registerRobotComponents({ set_c_pos_y, set_update, set_rendered, setVrMode })
  }, [])



  // Controllerへ渡す、全ジョイント角度とカメラリグ位置・姿勢の更新関数
  const controllerProps = {
    vrMode,
    body_link0_rotate, set_body_link0_rotate,
    base_link_left_rotate, set_base_link_left_rotate,
    base_link_right_rotate, set_base_link_right_rotate,

    link1_left_rotate, set_link1_left_rotate,
    link1_right_rotate, set_link1_right_rotate,
    link2_left_rotate, set_link2_left_rotate,
    link2_right_rotate, set_link2_right_rotate,
    link3_left_rotate, set_link3_left_rotate,
    link3_right_rotate, set_link3_right_rotate,
    link4_left_rotate, set_link4_left_rotate,
    link4_right_rotate, set_link4_right_rotate,
    link5_left_rotate, set_link5_left_rotate,
    link5_right_rotate, set_link5_right_rotate,
    link6_left_rotate, set_link6_left_rotate,
    link6_right_rotate, set_link6_right_rotate,

    gripper_base_left_rotate, set_gripper_base_left_rotate,
    gripper_base_right_rotate, set_gripper_base_right_rotate,
    finger_inner_left_rotate, set_finger_inner_left_rotate,
    finger_inner_right_rotate, set_finger_inner_right_rotate,
    finger_outer_left_rotate, set_finger_outer_left_rotate,
    finger_outer_right_rotate, set_finger_outer_right_rotate,

    c_pos_x,set_c_pos_x,c_pos_y,set_c_pos_y,c_pos_z,set_c_pos_z,
    c_deg_x,set_c_deg_x,c_deg_y,set_c_deg_y,c_deg_z,set_c_deg_z
  }

  const robotProps = { visible:true }

  // 初期読み込み後はフルシーンを描画し、読み込み前はアセットのみを配置する
  if(rendered){
    return (
    <>
      <a-scene scene arm-vr-control>
        {/* 広場の床と影を受ける床面 */}
        <a-plane position="0 1 0" rotation="-90 0 0" width="10" height="10" color="#7BC8A4" shadow></a-plane>
        {/* モデルアセットとロボット階層 */}
        <Assets/>
        <Robot_data {...robotProps}/>
        {/* シーン全体を照らす4方向のライティング */}
        <a-entity light="type: directional; color: #FFF; intensity: 0.25" position="1 1 1"></a-entity>
        <a-entity light="type: directional; color: #FFF; intensity: 0.25" position="-1 1 1"></a-entity>
        <a-entity light="type: directional; color: #EEE; intensity: 0.25" position="-1 1 -1"></a-entity>
        <a-entity light="type: directional; color: #FFF; intensity: 0.25" position="1 1 -1"></a-entity>
        <a-entity light="type: directional; color: #EFE; intensity: 0.05" position="0 -1 0"></a-entity>
        {/* カメラの位置・回転を制御するリグ */}
        <a-entity id="rig" position={`${c_pos_x} ${c_pos_y} ${c_pos_z}`} rotation={`${c_deg_x} ${c_deg_y} ${c_deg_z}`}>
          <a-camera id="camera" cursor="rayOrigin: mouse;" position="0 0 0" look-controls-enabled="false" wasd-controls-enabled="false"></a-camera>
        </a-entity>
      </a-scene>
      <Controller {...controllerProps}/>
    </>
    );
  }else{
    return(
      <a-scene>
        <Assets/>
      </a-scene>
    )
  }
}
