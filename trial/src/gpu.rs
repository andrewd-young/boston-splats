use crate::Result;
use boston_unbuilt::trial::Vertex;
use std::path::Path;
use wgpu::util::DeviceExt;
use wgpu::*;

const COLOR: TextureFormat = TextureFormat::Rgba8Unorm;
const DEPTH: TextureFormat = TextureFormat::Depth32Float;
const SAMPLES: u32 = 4;

pub struct Renderer {
    device: Device,
    queue: Queue,
    uniform: Buffer,
    group: BindGroup,
    sky: RenderPipeline,
    mesh: RenderPipeline,
    splat: RenderPipeline,
    triangles: Buffer,
    points: Buffer,
    triangle_vertices: u32,
    point_instances: u32,
    color: TextureView,
    depth: TextureView,
    resolved: Texture,
    resolved_view: TextureView,
    extent: Extent3d,
}

impl Renderer {
    pub async fn new(
        width: u32,
        height: u32,
        triangles: &[Vertex],
        points: &[Vertex],
    ) -> Result<Self> {
        let instance = Instance::new(&InstanceDescriptor {
            backends: Backends::METAL,
            ..Default::default()
        });
        let adapter = instance
            .request_adapter(&RequestAdapterOptions {
                power_preference: PowerPreference::HighPerformance,
                ..Default::default()
            })
            .await
            .ok_or("no Metal adapter found")?;
        let info = adapter.get_info();
        println!("{} ({:?})", info.name, info.backend);
        let (device, queue) = adapter
            .request_device(
                &DeviceDescriptor {
                    required_limits: Limits::default().using_resolution(adapter.limits()),
                    ..Default::default()
                },
                None,
            )
            .await?;
        let limit = device.limits().max_texture_dimension_2d;
        if width > limit || height > limit {
            return Err(format!("render size exceeds adapter texture limit of {limit}").into());
        }

        let uniform = device.create_buffer(&BufferDescriptor {
            label: Some("view and light"),
            size: 9 * 16,
            usage: BufferUsages::UNIFORM | BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let group_layout = device.create_bind_group_layout(&BindGroupLayoutDescriptor {
            label: None,
            entries: &[BindGroupLayoutEntry {
                binding: 0,
                visibility: ShaderStages::VERTEX_FRAGMENT,
                ty: BindingType::Buffer {
                    ty: BufferBindingType::Uniform,
                    has_dynamic_offset: false,
                    min_binding_size: None,
                },
                count: None,
            }],
        });
        let group = device.create_bind_group(&BindGroupDescriptor {
            label: None,
            layout: &group_layout,
            entries: &[BindGroupEntry {
                binding: 0,
                resource: uniform.as_entire_binding(),
            }],
        });
        let layout = device.create_pipeline_layout(&PipelineLayoutDescriptor {
            label: None,
            bind_group_layouts: &[&group_layout],
            push_constant_ranges: &[],
        });
        let shader = device.create_shader_module(ShaderModuleDescriptor {
            label: Some("scene"),
            source: ShaderSource::Wgsl(include_str!("scene.wgsl").into()),
        });
        let pipeline = |vertex,
                        fragment,
                        buffers: &[VertexBufferLayout],
                        depth_write_enabled,
                        alpha_to_coverage_enabled| {
            device.create_render_pipeline(&RenderPipelineDescriptor {
                label: Some(vertex),
                layout: Some(&layout),
                vertex: VertexState {
                    module: &shader,
                    entry_point: Some(vertex),
                    compilation_options: Default::default(),
                    buffers,
                },
                primitive: PrimitiveState {
                    topology: if alpha_to_coverage_enabled {
                        PrimitiveTopology::TriangleStrip
                    } else {
                        PrimitiveTopology::TriangleList
                    },
                    ..Default::default()
                },
                depth_stencil: Some(DepthStencilState {
                    format: DEPTH,
                    depth_write_enabled,
                    depth_compare: CompareFunction::LessEqual,
                    stencil: Default::default(),
                    bias: Default::default(),
                }),
                multisample: MultisampleState {
                    count: SAMPLES,
                    alpha_to_coverage_enabled,
                    ..Default::default()
                },
                fragment: Some(FragmentState {
                    module: &shader,
                    entry_point: Some(fragment),
                    compilation_options: Default::default(),
                    targets: &[Some(COLOR.into())],
                }),
                multiview: None,
                cache: None,
            })
        };
        let attributes = vertex_attr_array![0 => Float32x4, 1 => Unorm8x4, 2 => Sint8x4];
        let vertex_layout = |step_mode| VertexBufferLayout {
            array_stride: size_of::<Vertex>() as u64,
            step_mode,
            attributes: &attributes,
        };
        let sky = pipeline("sky_vs", "sky_fs", &[], false, false);
        let mesh = pipeline(
            "mesh_vs",
            "fs",
            &[vertex_layout(VertexStepMode::Vertex)],
            true,
            false,
        );
        let splat = pipeline(
            "point_vs",
            "fs",
            &[vertex_layout(VertexStepMode::Instance)],
            true,
            true,
        );
        let extent = Extent3d {
            width,
            height,
            depth_or_array_layers: 1,
        };
        let texture = |label, format, sample_count, usage| {
            device.create_texture(&TextureDescriptor {
                label: Some(label),
                size: extent,
                mip_level_count: 1,
                sample_count,
                dimension: TextureDimension::D2,
                format,
                usage,
                view_formats: &[],
            })
        };
        let attachment = TextureUsages::RENDER_ATTACHMENT;
        let color = texture("multisampled color", COLOR, SAMPLES, attachment)
            .create_view(&Default::default());
        let depth = texture("depth", DEPTH, SAMPLES, attachment).create_view(&Default::default());
        let resolved = texture(
            "resolved color",
            COLOR,
            1,
            attachment | TextureUsages::COPY_SRC,
        );
        let resolved_view = resolved.create_view(&Default::default());
        let upload = |label, vertices: &[Vertex]| {
            const _: () = assert!(size_of::<Vertex>() == 24);
            // The repr(C) vertex consists solely of initialized scalar arrays with no padding.
            let contents = unsafe {
                std::slice::from_raw_parts(
                    vertices.as_ptr().cast::<u8>(),
                    std::mem::size_of_val(vertices),
                )
            };
            device.create_buffer_init(&util::BufferInitDescriptor {
                label: Some(label),
                contents,
                usage: BufferUsages::VERTEX,
            })
        };
        let triangle_buffer = upload("triangles", triangles);
        let point_buffer = upload("splats", points);
        Ok(Self {
            device,
            queue,
            uniform,
            group,
            sky,
            mesh,
            splat,
            triangles: triangle_buffer,
            points: point_buffer,
            triangle_vertices: triangles.len().try_into()?,
            point_instances: points.len().try_into()?,
            color,
            depth,
            resolved,
            resolved_view,
            extent,
        })
    }

    pub fn frame(&self, uniforms: &[[f32; 4]; 9]) {
        self.queue
            .write_buffer(&self.uniform, 0, bytemuck::bytes_of(uniforms));
        let mut encoder = self.device.create_command_encoder(&Default::default());
        {
            let mut pass = encoder.begin_render_pass(&RenderPassDescriptor {
                label: Some("scene"),
                color_attachments: &[Some(RenderPassColorAttachment {
                    view: &self.color,
                    resolve_target: Some(&self.resolved_view),
                    ops: Operations {
                        load: LoadOp::Clear(Color::BLACK),
                        store: StoreOp::Discard,
                    },
                })],
                depth_stencil_attachment: Some(RenderPassDepthStencilAttachment {
                    view: &self.depth,
                    depth_ops: Some(Operations {
                        load: LoadOp::Clear(1.0),
                        store: StoreOp::Discard,
                    }),
                    stencil_ops: None,
                }),
                ..Default::default()
            });
            pass.set_bind_group(0, &self.group, &[]);
            pass.set_pipeline(&self.sky);
            pass.draw(0..3, 0..1);
            if self.triangle_vertices > 0 {
                pass.set_pipeline(&self.mesh);
                pass.set_vertex_buffer(0, self.triangles.slice(..));
                pass.draw(0..self.triangle_vertices, 0..1);
            }
            if self.point_instances > 0 {
                pass.set_pipeline(&self.splat);
                pass.set_vertex_buffer(0, self.points.slice(..));
                pass.draw(0..4, 0..self.point_instances);
            }
        }
        let submitted = self.queue.submit([encoder.finish()]);
        self.device
            .poll(Maintain::WaitForSubmissionIndex(submitted));
    }

    pub fn save(&self, path: &Path) -> Result<()> {
        let row_bytes = self.extent.width * 4;
        let padded =
            row_bytes.div_ceil(COPY_BYTES_PER_ROW_ALIGNMENT) * COPY_BYTES_PER_ROW_ALIGNMENT;
        let buffer = self.device.create_buffer(&BufferDescriptor {
            label: Some("image readback"),
            size: u64::from(padded) * u64::from(self.extent.height),
            usage: BufferUsages::MAP_READ | BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let mut encoder = self.device.create_command_encoder(&Default::default());
        encoder.copy_texture_to_buffer(
            self.resolved.as_image_copy(),
            TexelCopyBufferInfo {
                buffer: &buffer,
                layout: TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(padded),
                    rows_per_image: Some(self.extent.height),
                },
            },
            self.extent,
        );
        let submitted = self.queue.submit([encoder.finish()]);
        let slice = buffer.slice(..);
        let (sender, receiver) = std::sync::mpsc::channel();
        slice.map_async(MapMode::Read, move |result| {
            let _ = sender.send(result);
        });
        self.device
            .poll(Maintain::WaitForSubmissionIndex(submitted));
        receiver.recv()??;
        let readback = slice.get_mapped_range();
        let file = std::io::BufWriter::new(std::fs::File::create(path)?);
        let mut png = png::Encoder::new(file, self.extent.width, self.extent.height);
        png.set_color(png::ColorType::Rgba);
        png.set_depth(png::BitDepth::Eight);
        let mut writer = png.write_header()?;
        let mut stream = writer.stream_writer()?;
        use std::io::Write;
        let mut opaque_row = vec![0; row_bytes as usize];
        for row in readback.chunks_exact(padded as usize) {
            opaque_row.copy_from_slice(&row[..row_bytes as usize]);
            for alpha in opaque_row.iter_mut().skip(3).step_by(4) {
                *alpha = 255;
            }
            stream.write_all(&opaque_row)?;
        }
        stream.finish()?;
        writer.finish()?;
        Ok(())
    }
}
