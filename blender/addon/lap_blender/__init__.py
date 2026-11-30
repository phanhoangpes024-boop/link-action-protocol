"""LAP for Blender: any AI assistant changes the open scene with one link. Preview first, then apply.

The add-on is a LAP provider on http://127.0.0.1:8795. An assistant reads the public guide
(https://linkactionprotocol.com/blender/llms.txt) and writes a link; opening it shows rendered before and
after images; the person clicks Apply. Links carry declared operations only, never Python code.
"""
import webbrowser

import bpy

from . import engine, server

bl_info = {
    'name': 'LAP for Blender',
    'author': 'Hoang Phan',
    'version': (1, 0, 0),
    'blender': (4, 2, 0),
    'location': 'View3D > Sidebar > LAP',
    'description': 'Any AI assistant changes your scene with one link: preview, then apply',
    'doc_url': 'https://linkactionprotocol.com/blender',
    'category': 'Interface',
}


def _prefs():
    addon = bpy.context.preferences.addons.get(__package__)
    return addon.preferences if addon else None


class LAP_Preferences(bpy.types.AddonPreferences):
    bl_idname = __package__

    port: bpy.props.IntProperty(name='Port', default=engine.SPEC['port'], min=1024, max=65535,
                                description='Links from assistants use this port; keep 8795 unless it is taken')
    autostart: bpy.props.BoolProperty(name='Start with Blender', default=True)
    preview_engine: bpy.props.EnumProperty(
        name='Preview render', default='CYCLES',
        items=[('CYCLES', 'Cycles (realistic, a few seconds)', ''), ('BLENDER_WORKBENCH', 'Workbench (instant, flat)', ''),
               ('BLENDER_EEVEE', 'EEVEE', '')])
    preview_samples: bpy.props.IntProperty(name='Samples', default=24, min=4, max=256)

    def draw(self, context):
        col = self.layout.column()
        col.prop(self, 'port')
        col.prop(self, 'autostart')
        col.prop(self, 'preview_engine')
        col.prop(self, 'preview_samples')


def _start():
    p = _prefs()
    server.start(port=p.port if p else engine.SPEC['port'], engine_name=p.preview_engine if p else 'CYCLES',
                 samples=p.preview_samples if p else 24)


class LAP_OT_start(bpy.types.Operator):
    bl_idname = 'lap.start'
    bl_label = 'Start LAP'
    bl_description = 'Listen for links on this computer (127.0.0.1)'

    def execute(self, context):
        server.stop()
        _start()
        if server.STATE and server.STATE.error:
            self.report({'ERROR'}, server.STATE.error)
            return {'CANCELLED'}
        return {'FINISHED'}


class LAP_OT_stop(bpy.types.Operator):
    bl_idname = 'lap.stop'
    bl_label = 'Stop LAP'

    def execute(self, context):
        server.stop()
        return {'FINISHED'}


class LAP_OT_copy_scene(bpy.types.Operator):
    bl_idname = 'lap.copy_scene'
    bl_label = 'Copy scene for AI'
    bl_description = 'Copy a ready prompt with the scene (object names, positions, sizes) to paste into any AI chat'

    def execute(self, context):
        from . import pages
        lang = 'vi' if bpy.app.translations.locale.startswith('vi') else 'en'
        base = server.STATE.base if server.running() else f'http://127.0.0.1:{engine.SPEC["port"]}'

        class _S:
            pass
        s = _S()
        s.base = base
        context.window_manager.clipboard = pages.prompt_text(s, lang, engine.summary(context.scene))
        self.report({'INFO'}, 'Copied. Paste it into your AI chat and say what you want.')
        return {'FINISHED'}


class LAP_OT_open(bpy.types.Operator):
    bl_idname = 'lap.open'
    bl_label = 'Open in browser'

    def execute(self, context):
        webbrowser.open(server.STATE.base + '/' if server.running() else 'https://linkactionprotocol.com/blender')
        return {'FINISHED'}


class LAP_OT_undo(bpy.types.Operator):
    bl_idname = 'lap.undo'
    bl_label = 'Undo'
    bl_description = 'Take this change back'
    receipt: bpy.props.StringProperty()

    def execute(self, context):
        missed = server.undo_receipt(self.receipt) if server.STATE else []
        if missed:
            self.report({'WARNING'}, 'Could not restore: ' + ', '.join(missed))
        return {'FINISHED'}


class LAP_PT_panel(bpy.types.Panel):
    bl_label = 'LAP'
    bl_idname = 'LAP_PT_panel'
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'LAP'

    def draw(self, context):
        layout = self.layout
        st = server.STATE
        col = layout.column(align=True)
        if server.running():
            col.label(text=f'Listening: {st.base}', icon='LINKED')
            row = col.row(align=True)
            row.operator('lap.open', icon='URL')
            row.operator('lap.stop', text='', icon='PAUSE')
        else:
            if st and st.error:
                col.label(text=st.error, icon='ERROR')
            col.operator('lap.start', icon='PLAY')
        layout.operator('lap.copy_scene', icon='COPYDOWN')
        if st and st.order:
            box = layout.box()
            box.label(text='Recent changes')
            for rid in st.order[:5]:
                r = st.receipts[rid]
                row = box.row()
                label = r['title'] or (r['steps_en'][0] if r['steps_en'] else rid)
                row.label(text=label[:40], icon='CHECKMARK' if r['status'] == 'applied' else 'LOOP_BACK')
                if r['status'] == 'applied':
                    row.operator('lap.undo', text='', icon='LOOP_BACK').receipt = rid


CLASSES = (LAP_Preferences, LAP_OT_start, LAP_OT_stop, LAP_OT_copy_scene, LAP_OT_open, LAP_OT_undo, LAP_PT_panel)


def _autostart():
    p = _prefs()
    if (p is None or p.autostart) and not server.running() and not bpy.app.background:
        _start()
    return None


def register():
    for cls in CLASSES:
        bpy.utils.register_class(cls)
    # persistent: Blender drops ordinary timers when it opens a .blend file right after start-up.
    bpy.app.timers.register(_autostart, first_interval=1.0, persistent=True)


def unregister():
    server.stop()
    for cls in reversed(CLASSES):
        bpy.utils.unregister_class(cls)
