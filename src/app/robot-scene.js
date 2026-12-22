// ロボット用glTFモデルをA-Frameのアセットとして登録する
export const Assets = ()=>{
  return (
    <a-assets>
      {/*MODEL*/}
      <a-asset-items id="body_link0" src="body_link0.gltf" ></a-asset-items>
      <a-asset-items id="base_link_left" src="base_link_left.gltf" ></a-asset-items>
      <a-asset-items id="base_link_right" src="base_link_right.gltf" ></a-asset-items>
      <a-asset-items id="link1_left" src="link1_left.gltf" ></a-asset-items>
      <a-asset-items id="link1_right" src="link1_right.gltf" ></a-asset-items>
      <a-asset-items id="link2_left" src="link2_left.gltf" ></a-asset-items>
      <a-asset-items id="link2_right" src="link2_right.gltf" ></a-asset-items>
      <a-asset-items id="link3_left" src="link3_left.gltf" ></a-asset-items>
      <a-asset-items id="link3_right" src="link3_right.gltf" ></a-asset-items>
      <a-asset-items id="link4_left" src="link4_left.gltf" ></a-asset-items>
      <a-asset-items id="link4_right" src="link4_right.gltf" ></a-asset-items>
      <a-asset-items id="link5_left" src="link5_left.gltf" ></a-asset-items>
      <a-asset-items id="link5_right" src="link5_right.gltf" ></a-asset-items>
      <a-asset-items id="link6_left" src="link6_left.gltf" ></a-asset-items>
      <a-asset-items id="link6_right" src="link6_right.gltf" ></a-asset-items>
      <a-asset-items id="gripper_base_left" src="gripper_base_left.gltf" ></a-asset-items>
      <a-asset-items id="gripper_base_right" src="gripper_base_right.gltf" ></a-asset-items>
      <a-asset-items id="finger_inner_left" src="finger_inner_left.gltf" ></a-asset-items>
      <a-asset-items id="finger_inner_right" src="finger_inner_right.gltf" ></a-asset-items>
      <a-asset-items id="finger_outer_left" src="finger_outer_left.gltf" ></a-asset-items>
      <a-asset-items id="finger_outer_right" src="finger_outer_right.gltf" ></a-asset-items>
    </a-assets>
  )
}

// 左右腕とグリップを親子関係にしたロボットモデル階層を構築する
export const Robot_data = (props)=>{
  const {visible=true} = props
  return (<>{visible?
      <a-entity gltf-model="#body_link0" obj-id="body_link0">
        {/* 左腕のジョイント階層とグリップ */}
        <a-entity gltf-model="#base_link_left" obj-id="base_link_left">
          <a-entity gltf-model="#link1_left" obj-id="link1_left">
            <a-entity gltf-model="#link2_left" obj-id="link2_left">
              <a-entity gltf-model="#link3_left" obj-id="link3_left">
                <a-entity gltf-model="#link4_left" obj-id="link4_left">
                  <a-entity gltf-model="#link5_left" obj-id="link5_left">
                    <a-entity gltf-model="#link6_left" obj-id="link6_left">
                      <a-entity gltf-model="#gripper_base_left" obj-id="gripper_base_left">
                        <a-entity gltf-model="#finger_inner_left" obj-id="finger_inner_left">
                        </a-entity>
                        <a-entity gltf-model="#finger_outer_left" obj-id="finger_outer_left">
                        </a-entity>
                      </a-entity>
                    </a-entity>
                  </a-entity>
                </a-entity>
              </a-entity>
            </a-entity>
          </a-entity>
        </a-entity>
        {/* 右腕のジョイント階層とグリップ */}
        <a-entity gltf-model="#base_link_right" obj-id="base_link_right">
          <a-entity gltf-model="#link1_right" obj-id="link1_right">
            <a-entity gltf-model="#link2_right" obj-id="link2_right">
              <a-entity gltf-model="#link3_right" obj-id="link3_right">
                <a-entity gltf-model="#link4_right" obj-id="link4_right">
                  <a-entity gltf-model="#link5_right" obj-id="link5_right">
                    <a-entity gltf-model="#link6_right" obj-id="link6_right">
                      <a-entity gltf-model="#gripper_base_right" obj-id="gripper_base_right">
                        <a-entity gltf-model="#finger_inner_right" obj-id="finger_inner_right">
                        </a-entity>
                        <a-entity gltf-model="#finger_outer_right" obj-id="finger_outer_right">
                        </a-entity>
                      </a-entity>
                    </a-entity>
                  </a-entity>
                </a-entity>
              </a-entity>
            </a-entity>
          </a-entity>
        </a-entity>
      </a-entity>
    :null}</>
  )
}