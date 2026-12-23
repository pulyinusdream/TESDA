window.generatorScheduleAdmin = {
    renderForm() {
        return window.generatorScheduleShared.render('admin');
    },

    save() {
        window.generatorScheduleShared.save();
        alert('Success! The generator maintenance schedule has been saved.');
    }
};
