window.generatorScheduleUser = {
    renderForm() {
        return window.generatorScheduleShared.render('user');
    },

    save() {
        window.generatorScheduleShared.save();
        alert('Success! The generator maintenance schedule has been submitted.');
    }
};
